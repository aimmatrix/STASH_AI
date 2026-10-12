# Analytics core and PostHog SDK behaviour (read-only audit)

Repo: `the behaviour-intel worktree` @ f1dcad5b (clean worktree off origin/main).
SDK: `posthog-react-native` 4.41.1 + `@posthog/core` 1.25.2 (node_modules is a symlink to `../STASH_AI-atlas-memory-v2/node_modules`).
Nothing in the repo was edited. No PostHog/Supabase data was queried in this phase: every statement is from code.

Legend: **[V]** verified in code (path:line given). **[I]** inferred (reasoning or external PostHog/Supabase/React behaviour, not provable from this repo).
Distinctions kept: *missing data* (the event/property is never produced), *no observed use* (code can fire it; usage unknown here), *feature unavailable / cannot fire* (no caller or dependency absent).

Minified SDK files (`posthog-rn.js`, `PostHogProvider.js`, `autocapture.js`, `storage.js`, `native-deps.js`) are one physical line each, so they are cited by file + symbol. `@posthog/core/dist/*.js` are unminified and cited by line.

---

## 0. Headline findings (ranked)

1. **No OS / platform on any event [V].** `posthog-react-native/dist/native-deps.js` `getAppProperties` only sets `$os_name`, `$os_version`, `$device_name`, `$device_manufacturer`, `$is_emulator` via `expo-device` or `react-native-device-info`. Neither package exists in node_modules (checked top level and depth 4) nor in `package.json`. The app never registers a platform super property (only `market_device`, `lib/analyticsTraits.ts:118`). => iOS vs Android cannot be split in PostHog. *Missing data.* Confirms the 2026-10-09 audit lead (REPORT.md:179) and gives the root cause.
2. **No OTA / update id, channel, runtime or environment on events [V].** `$app_version`/`$app_build` come from `expo-application` native values (native-deps.js), so an OTA bundle reports the store version (the code itself admits it: `lib/analytics.ts:217-218`). No `Updates.updateId` use anywhere in app/lib/context/hooks/components (grep: 0 hits). No `environment`/dev flag: `lib/posthog.ts:21-33` only disables when the token is missing, so dev clients with a token write into the production project. *Missing data.*
3. **Exact money and bearer codes leave the device despite the policy at `lib/analytics.ts:39-48` [V].**
   - `goal_reserve_notice` passes `reserved_per_day`, `required_per_day` raw (`lib/analytics.ts:362-368`; caller `app/(tabs)/goals/new.tsx:481-487` passes `notice.appliedPerDay`, `notice.line.requiredPerDay`).
   - `goal_invite_shared` ships `invite_code` (`lib/analytics.ts:371-372`; caller `app/(tabs)/goals/new.tsx:565`), the code that lets anyone join the goal.
   - `product_discovery_view.query` = Atlas `item_query`/`item_label` parsed from the user's chat (`lib/analytics.ts:1008-1009`; `app/assistant/[id].tsx:2956,2970`).
   - Exit-survey `detail` free text (`lib/analytics.ts:751-754`; `lib/exitSurvey.ts:39-58`).
   - None of these are covered by `__tests__/analyticsPrivacy.test.ts`.
4. **Touch autocapture ships database ids and another user's id through `testID` [V].** `propsToCapture: ['testID','ph-label']` (`lib/posthogAutocapture.ts:10`) captures every ancestor's testID (`autocapture.js` walks `_targetInst.return` up to 20 labelled elements). 95 dynamic testIDs exist; examples: `family-add-friend-${f.user_id}` (`app/family/index.tsx:808`, the friend's Supabase id = their PostHog distinct_id), `activity-row-${item.id}` (`components/ActivityModal.tsx:99`), `memory-row-${row.id}` (`app/profile/atlas-memory.tsx:404`), `subscription-${row.id}` (`components/calendar/SubscriptionsCard.tsx:44`), `day-${dateStr}` (`components/calendar/MonthGrid.tsx:146`). `before_send` only scrubs `Application *` events (`lib/posthogAutocapture.ts:26`).
5. **Batches are permanently dropped on any non-network HTTP failure after ~9 s of retries [V].** `@posthog/core/dist/posthog-core-stateless.js:627` persists the queue cut (drops the batch of up to 100) for every non-`PostHogFetchNetworkError`; retries are 3 x fixed 3000 ms (`:100-104`, `utils/index.js:247-260`, no backoff). An ingestion 5xx/429 window longer than that loses data; overflow at 1000 silently drops the oldest (`:478-481`). Combined with a build-time exemption that lets a native build ship without `POSTHOG_HOST` (`scripts/check-env.js:70-82`) and the SDK default host `https://us.i.posthog.com` (`posthog-core-stateless.js:92`) while the project is EU, a host-less build would send to the wrong region and drop every batch (OTA path is gated: `scripts/ota-release.js:12,26-28`).
6. **The no-op fallback crashes the tree it is meant to protect [V].** `createNoopClient` (`lib/posthog.ts:36-57`) has no `debug` or `autocapture`; `PostHogProvider` calls `posthog.debug(debug)` in a `useEffect` unconditionally and `posthog.autocapture(...)` on every touch end (`PostHogProvider.js`, `autocapture.js`). If `new PostHog()` throws (the case `lib/posthog.ts:16-19` was written for), the effect throws inside `<ErrorBoundary>` (`app/_layout.tsx:1387-1439`) and the whole app shows the error fallback. Untested: every suite mocks `lib/posthog` (e.g. `__tests__/analyticsPrivacy.test.ts:18-20`).
7. **`sign_up` / `activated` are once-per-INSTALL, not per user, and `sign_up` likely misses onboarding email sign-ups [V code path, I impact].** Flags `analytics:signup_v1` / `analytics:activated_v1` are never cleared (`lib/analytics.ts:1247-1298`; no removal anywhere). The main onboarding email path calls `signUp` without `markSignUpOnce` (`components/onboarding/plan/screens/SavePlanScreen.tsx:276`), so it depends on `trackSignUpIfNew`'s 60 s `created_at` vs `last_sign_in_at` window (`lib/analytics.ts:1309-1319`, called `context/AuthContext.tsx:527`), which a confirm link opened later than 60 s fails (Supabase timestamp semantics = [I]).
8. **Currency-blind amount bands [V].** `amountBand` (`lib/analytics.ts:49-57`) bands the absolute number with no currency; only `transaction_logged` also sends `currency` (`:306-314`). `pot_deposited/withdrawn`, `goal_created`, `event_created`, `runway_created/topup`, `save_plan_created`, `roundup_swept`, `merchant_nudge_shown`, `challenge_created` do not, so GBP and NGN (the audit's largest install country) share the same bands. A second, incompatible vocabulary `amount_bucket` ('under_10', '10_49', ...) is copy-pasted in `hooks/useGoals.tsx:60-66`, `app/(tabs)/goals/[id].tsx:136-142`, `hooks/useGoalWithdrawals.ts:11-17`.
9. **`$screen_name` attribution is shifted for mount-time events [V async + I React order].** SDK `screen()` awaits `_initPromise` before `registerForSession({$screen_name})` (`posthog-rn.js` `screen`). The root effect that calls it (`app/_layout.tsx:1171-1184`) runs after child effects, so events a new screen fires on mount carry the previous `$screen_name`.
10. **Person processing is effectively "always" from ~3.8 s after first launch [V].** Default `personProfiles: 'identified_only'` (`posthog-core.js:45`), but `initInstallAttribution` runs for every launch after `SPLASH_TOTAL_MS` (`app/_layout.tsx:704-709`), its first commit calls `setPersonProps` (`lib/installAttributionCapture.ts:129-137`), and `setPersonProperties` sets `EnablePersonProcessing=true` (`posthog-core.js:734-739,718-724`). Every install, including App Review / test farms, gets a person profile; events before that are personless.

---

## 1. `lib/analytics.ts` public surface

### 1.1 Exports [V]
| Export | Line | Behaviour |
|---|---|---|
| `ONBOARDING_FLOW_VERSION` = `v6_uk_spend`, `ONBOARDING_SWIPE_FLOW_VERSION` = `v8_swipe3` | 25, 27 | stamped as `flow_version` on onboarding_* / signup_*; comment at 215 still says `v7_swipe` (stale naming) |
| `SpendScanOutcomeKind`, `ProPlan`, `TransactionLogSurface`, `LogSheetEntry`, `RestoreSurface` (types) | 36, 168, 175, 187, 204 | |
| `amountBand(n)` | 49-57 | abs value -> '0','<10','10-50','50-100','100-500','500+'; no currency |
| `identifyUser(userId, props)` | 65-73 | `posthog.identify(userId, {$set: props, $set_once: {first_seen_at: new Date().toISOString()}})`; not wrapped in try/catch itself |
| `setIncomeModeProperty(user, mode)` | 81-94 | skips `is_anonymous === true`; calls identifyUser with `{income_mode}` |
| `setPersonProps(set, setOnce)` | 101-110 | `posthog.setPersonProperties`; try/catch |
| `track(event, props)` | 120-129 | `posthog.capture(event, {...props, ...featureProps(event)})`; try/catch |
| `screen(pathname, opts)` | 143-160 | `posthog.screen(normalizeScreenPath(pathname), {previous_screen (normalised), param_keys (sorted keys only), resumed?, feature, feature_area})`; try/catch (sync only; the SDK promise is not awaited/caught) |
| `Analytics` object | 206-1230 | 253 typed builders, one event each (plus `merchantHash` helper 1223-1229) |
| `ACTIVATED_FLAG_KEY` re-export | 1238 | |
| `markActivatedOnce(firstAction)` | 1247-1267 | AsyncStorage guard then `posthog.capture('activated', {first_action, $set_once:{activated_at, activation_action}, feature...})` |
| `markSignUpOnce(method)` | 1281-1298 | AsyncStorage guard `analytics:signup_v1` then `posthog.capture('sign_up', {method, $set_once:{signed_up_at, signup_method}, feature...})` |
| `trackSignUpIfNew(user)` | 1309-1323 | fires markSignUpOnce(provider) only if `abs(last_sign_in_at - created_at) <= 60 s` |

### 1.2 Sanitisation model [V]
- **No allowlist, no blocklist, no size/count/length limits, no type coercion at runtime.** `track()` forwards whatever the builder passes (`lib/analytics.ts:125`). Privacy is enforced per builder by hand (banding, dropping `pot_name` at 334-337, dropping `item` at 1069-1070, dropping `price` at 724-734) and by a source-reading test (`__tests__/analyticsPrivacy.test.ts:88-240`).
- 153 of 253 builders pass the caller object straight through (`track('x', props)`) and 15 more spread it (`{...props, ...}`), so any extra key a caller adds via a cast or an untyped object ships (count from a script over `lib/analytics.ts:206-1230`).
- `feature`/`feature_area` are always stamped last, so a caller can never override them (`:125`); `gated_feature` exists for that reason (`:703-706`).
- `track()` is also exported and called directly with literal names from 25 files (45 event names not in the Analytics object, e.g. `checkin_*`, `statement_scan_*`, `review_prompt_*`, `notif_preprompt_*`, `selfclaim_*`); all are in the registry (`lib/analyticsFeatures.json`), but their props bypass the typed builders.
- The only global filter is `before_send: scrubLifecycleUrls` (`lib/posthog.ts:32`, `lib/posthogAutocapture.ts:22-37`): removes `url`, `$deeplink`, `referring_application` from `Application *` events only. SDK `_runBeforeSend` is fail-open: an exception is logged and the event passes unchanged (`posthog-core.js:789-797`).

### 1.3 Amount banding coverage [V]
Banded with `amountBand`: transaction_logged (308), pot_deposited (335), pot_withdrawn (337), goal_created target (344), event_created (395), runway_created (412), runway_topup (419), challenge_created cap (469), save_plan_created (1015), merchant_nudge_shown est_saving (1022), roundup_swept (1083).
Not banded: goal_reserve_notice reserved_per_day / required_per_day (362-368). Caller-banded with the other vocabulary: goal_savings_added / goal_coach_contribution_confirmed `amount_bucket` (1195, 1214).
Ratios/counts sent raw (not money): event_completed funded_pct rounded to 5 (402), runway pct_left, habit_change pct_change, challenge completion_rate.

### 1.4 Super / session / common properties
| Property | Source | Status |
|---|---|---|
| `market_device` | `register` at module load `app/_layout.tsx:1129` -> `lib/analyticsTraits.ts:115-125`; re-registered after reset `context/AuthContext.tsx:473` | [V] only app super property |
| `$screen_name` | session prop set by SDK `screen()` (`registerForSession`) | [V] on every event after the first $screen; cleared by reset |
| `feature`, `feature_area` | per event from registry `lib/analyticsFeatures.ts:69-81` | [V] custom events and $screen only (not $autocapture / SDK lifecycle / $identify / $set) |
| `$lib`, `$lib_version` | `posthog-core-stateless.js:126-131` | [V] |
| `$app_version`, `$app_build`, `$app_name`, `$app_namespace` | `expo-application` in native-deps.js | [V] code path; `expo-application` 7.0.8 is present only transitively (expo-notifications / expo-auth-session); native linking [I] |
| `$device_type` = 'Mobile' | native-deps.js | [V] |
| `$locale`, `$timezone` | `expo-localization` (in package.json) | [V] |
| `$screen_width`, `$screen_height` | posthog-rn.js `getCommonEventProperties` | [V] |
| `$os_name`, `$os_version`, `$device_name`, `$device_manufacturer`, `$is_emulator` | expo-device / RN device-info | **[V] missing data** (neither installed) |
| `$session_id` | `posthog-core.js:112-120` | [V] |
| `$process_person_profile`, `$is_identified` | `posthog-core.js:198-200` | [V] |
| `$active_feature_flags`, `$feature/*` | `posthog-core.js:102-111` | [V] only if flags exist |
| `$geoip_disable` | stateful core passes `disableGeoip ?? false` (`posthog-core.js:36`) | [V] GeoIP is ON |
| OTA update id / channel / runtime version | none | **[V] missing data** |
| environment (dev/preview/prod), `__DEV__` | none | **[V] missing data** |
| network state (NetInfo installed) | none | **[V] missing data** |
| Pro / tier | none as super prop | [V] missing (only per-event on some builders) |
| timestamps | SDK stamps `timestamp` at enqueue, `sent_at` at flush | [V] see 2.3 |

---

## 2. SDK facts (posthog-react-native 4.41.1 / @posthog/core 1.25.2)

### 2.1 Config actually applied [V]
`lib/posthog.ts:20-33`: `host` from `extra.posthogHost` (env `POSTHOG_HOST`, `app.config.js:56`), `disabled: !token`, `flushAt 20`, `flushInterval 10000`, `maxBatchSize 100`, `maxQueueSize 1000`, `requestTimeout 10000`, `fetchRetryCount 3`, `fetchRetryDelay 3000`, `before_send`. All numeric values equal the SDK defaults (`posthog-core-stateless.js:93-105`). Not set (so defaults): `persistence 'file'`, `captureAppLifecycleEvents` (on), `enablePersistSessionIdAcrossRestart` (off), `personProfiles 'identified_only'`, `sessionExpirationTimeSeconds 1800`, `preloadFeatureFlags true`, `disableSurveys false`, `errorTracking` autocapture off (`error-tracking/index.js` `resolveAutocaptureOptions` default `false`), no session replay package installed.
Host default if `POSTHOG_HOST` is absent: `https://us.i.posthog.com` (`posthog-core-stateless.js:92`). Project is EU.

### 2.2 Queue persistence [V]
- Storage: `persistence 'file'` -> `buildOptimisticAsyncStorage` (native-deps.js) picks `expo-file-system` new API (`new File(Paths.document, key)`) because expo-file-system 19.0.23 is installed; AsyncStorage is the fallback.
- One file `.posthog-rn.json` (storage.js `POSTHOG_STORAGE_KEY`), JSON `{version:'v1', content:{...all persisted props incl. queue}}`.
- Persisted keys (`@posthog/core/dist/types.js:44-71`): anonymous_id, distinct_id, props, enable_person_processing, person_mode, feature flags, queue, opted_out, session_id, session_start_timestamp, session_timestamp, person_properties, group_properties, installed_app_build, installed_app_version, session_replay, surveys, remote_config, device_id, ...
- Every `setPersistedProperty` rewrites the whole file, no debounce (storage.js `setItem` -> `persist`). `File.write` is synchronous (`expo-file-system/build/ExpoFileSystem.types.d.ts:207` returns `void`). Each capture writes at least twice (session timestamp in `getSessionId`, `posthog-core.js:134`; queue in `enqueue`, `posthog-core-stateless.js:485`). [I] With an offline queue near 1000 events this is a synchronous multi-hundred-KB write on the JS thread per event/touch.
- Storage is preloaded async; until then `_isInitialized=false` and `wrap()` defers calls (`posthog-core-stateless.js:121-125`, posthog-rn.js constructor `_isInitialized=false` ... `initAfterStorage`).

### 2.3 Capture, uuid, timestamp, flush, retry, overflow [V]
- `prepareMessage` (`posthog-core-stateless.js:526-545`): `timestamp = currentISOTime()` at enqueue (`:532`), `uuid = uuidv7()` at enqueue (`:533`). The queued message keeps both; offline events retain occurrence time. `sent_at` is set at flush (`:596`). [I] PostHog ingestion uses `sent_at` vs `timestamp` to correct device clock skew.
- `distinct_id` is fixed at capture time (`posthog-core.js:195`).
- `enqueue` (`posthog-core-stateless.js:471-490`): optedOut -> drop new event; `before_send`; if `queue.length >= maxQueueSize` -> `queue.shift()` (oldest dropped, logged only in debug); flush when `>= flushAt`; timer flush after `flushInterval`.
- `_flush` (`:576-635`): batches of `maxBatchSize`; 413 halves the batch size and retries (`:622-626`); **network error -> batch kept**; **any other error (HTTP 4xx/5xx after retries) -> batch removed from the queue (`:627`) and lost**.
- `fetchWithRetry` (`:636-670`) + `retriable` (`utils/index.js:247-260`): `retryCount+1` attempts, fixed `retryDelay` (no backoff), `AbortController` timeout `requestTimeout`.
- RN flushes on every AppState change except 'unknown' (posthog-rn.js constructor `AppState.addEventListener`).
- [I] Duplicates: a request that the server accepts but whose response exceeds 10 s is retried as a network error with the same uuids. PostHog's events table only collapses identical uuid rows at background merge time (ReplacingMergeTree); not a hard guarantee at query time. Not verifiable from this repo.

### 2.4 Identity [V]
- `identify(id, props)` (`posthog-core.js:166-191`): requires person processing (sets it); if id differs, stores previous distinct id as anonymous id, sets distinct id + person_mode 'identified', enqueues `$identify` with `$anon_distinct_id` (`:176`) and `$set`/`$set_once`; if the id is unchanged it degrades to `setPersonProperties` -> a `$set` event (`:189`), deduped only by an in-memory hash (`:740-741`).
  - App calls: `context/AuthContext.tsx:271` (non-anonymous users only, `:268`) with `$set_once.first_seen_at = authUser.created_at`; `lib/analytics.ts:69` with `$set_once.first_seen_at = new Date()` -> the hash changes on every call, so each income-mode read (launch, `TOKEN_REFRESHED`, `SIGNED_IN`: `hooks/useIncomeMode.ts:115-152`) emits a `$set`. Root cause of the audit's "excess $set" (REPORT.md:1094).
  - RN wrapper caches `{'$set_once': '[object Object]'}` as a flag person property when properties lack `$set` (posthog-rn.js `identify` stringifies values). Cosmetic.
- `alias()` (`posthog-core.js:205-212`) -> `$create_alias`; **never called by the app** (grep).
- `reset()` (RN posthog-rn.js `reset` -> core `posthog-core.js:90-101`): clears every persisted key except `queue` and (RN default) `installed_app_build`, `installed_app_version`, `device_id`; clears super props, session props, person-processing flag, opted_out, session id; new anonymous id on next use. **Queued events are kept and keep their original distinct_id** (fixed at capture). App calls it only on `SIGNED_OUT` from a non-anonymous session (`context/AuthContext.tsx:458-474`), then re-registers `market_device`.
- `sign_out` is captured before reset (`context/AuthContext.tsx:741`), so it lands on the user.

### 2.5 Person profiles [V]
`identified_only` (`posthog-core.js:45`); `_hasPersonProcessing` = identified OR groups OR persisted `enable_person_processing` (`:710-717`). `setPersonProperties`, `identify`, `alias`, `group` set the flag (`:718-724`). The app's first-launch install attribution (`app/_layout.tsx:704-709` -> `lib/installAttributionCapture.ts:118-137`) and notification permission sync (`lib/notificationPermission.ts:179`) call `setPersonProps`, so anonymous devices become person-processed shortly after first launch. Before that (Application Installed/Opened, first `$screen`, maybe `onboarding_started`) events are personless and any `$set_once` they carry is ignored [I: PostHog ingestion skips person updates when `$process_person_profile=false`].

### 2.6 optOut / optIn [V]
`optOut()` / `optIn()` set persisted `opted_out` (`posthog-core-stateless.js:135-144`); `enqueue` refuses new events while opted out (`:473`); `_flush` does not check it, so already-queued events still send; `reset()` clears `opted_out`. **The app never calls optOut/optIn** (grep) and has no user-facing analytics opt-out.

### 2.7 Sessions [V]
`$session_id` = uuidv7, rotated after 30 min without an event or 24 h max (`posthog-core.js:121-136`, `:42-44`); RN wipes it at every cold start because `enablePersistSessionIdAcrossRestart` is unset (posthog-rn.js `initAfterStorage`). A "session" is therefore one app process or a 30-min activity window, whichever is shorter.

### 2.8 Lifecycle events [V]
`captureAppLifecycleEvents` runs unless explicitly `false` (posthog-rn.js constructor): `Application Installed` (no persisted installed_app_build), `Application Updated` (native build changed; props previous_version/previous_build), `Application Opened` (every cold start, `url` = `Linking.getInitialURL()`, scrubbed by before_send), `Application Became Active`, `Application Backgrounded`. OTA updates never produce `Application Updated`.

### 2.9 before_send [V]
Supported as function or array (`posthog-core.js:753-799`), applied at enqueue to every message type (capture, identify, autocapture). Used only for `scrubLifecycleUrls`.

### 2.10 Disabled client [V/I]
With no token the real client is built with `disabled: true` (`lib/posthog.ts:21-23`): `wrap()` no-ops captures (`posthog-core-stateless.js:121-123`). [I] Remote-config/flags fetches are not wrapped by `disabled` and may still hit the default host with `placeholder_key`; only relevant to key-less dev builds.

---

## 3. No-op fallback and blocking

- **When it applies [V]:** only if `new PostHog(...)` throws (`lib/posthog.ts:59-65`). Missing key => real disabled client, not the no-op. Tests: all suites that touch analytics mock `../lib/posthog` (8 `jest.mock` sites, e.g. `__tests__/analyticsPrivacy.test.ts:18-20`), so neither the real config nor the no-op is exercised.
- **No-op is incomplete [V]:** lacks `debug` (called by `PostHogProvider` in `useEffect`), `autocapture` (called per touch), `getDistinctId`, `getSessionId`, `ready`, `on`. See headline 6.
- **Awaits on analytics in critical paths [V]: none.** Only `await` is internal (`lib/analytics.ts:1319`). Call sites use `void` / `.catch` (e.g. `app/(auth)/signup.tsx:84`, `components/QuickExpenseModal.tsx:440`, `context/AuthContext.tsx:527`). `syncAnalyticsTraits(...).catch` (`app/_layout.tsx:761`). Auth: `posthog.identify` in try/catch (`context/AuthContext.tsx:270-276`); `reset` in try/catch (`:467-471`).
- **Synchronous cost [V/I]:** each capture runs `enrichProperties` + `before_send` + full-file synchronous persist (2.2). Not awaited, but on the JS thread.
- **Unhandled async [V]:** `posthog.screen` returns a promise; `lib/analytics.ts:157` only catches synchronous throws.
- **Module-load safety [V]:** client construction try/catch (`lib/posthog.ts:59-65`); registry sort try/catch (`lib/analyticsFeatures.ts:27-33`); `registerDeviceMarket` try/catch (`lib/analyticsTraits.ts:115-125`).

---

## 4. Route / screen tracking

### 4.1 Wiring [V]
- `usePathname()` + `useGlobalSearchParams()` in `RootLayout` (`app/_layout.tsx:1155-1156`); effect fires `trackScreen` only when the pathname string changes (`:1171-1184`) and starts the dwell timer.
- Resume: background -> active re-sends the current screen with `resumed: true` (`:1193-1208`); inactive -> active does not.
- `screen_time` via `createScreenTimer` (`app/_layout.tsx:1159-1161`, `lib/screenTimer.ts:80-121`): min 300 ms, max 30 min, `ended_by` navigate/background; the event's registry `feature` is `platform` (`lib/analyticsFeatures.json` events.screen_time) and the screen's feature is in `screen_feature` (`lib/analytics.ts:968-969`).
- SDK navigation autocapture is off (`captureScreens: false`, `lib/posthogAutocapture.ts:6`).

### 4.2 Normalisation `normalizeScreenPath` (`lib/screenTimer.ts:49-72`) [V]
Query/hash dropped; each segment percent-decoded; undecodable or containing `@`/`%` -> `:id`; second segment under `add-friend`, `join`, `join-challenge`, `join-goal`, `join-split`, `web-audit` -> `:code`; UUID, all-digits, >=8 hex, any 4-digit run, or >=6 chars containing a digit -> `:id`; otherwise only `[A-Za-z0-9_()-]+` passes, anything else `:id`. Params: only sorted KEYS ship (`lib/analytics.ts:148`).
No static route file name contains a digit (find over app/: 0), so no false `:id` on real route words.

### 4.3 Dynamic routes (25 files) [V]
| Route file | Param values (evidence) | Tracked as |
|---|---|---|
| `app/(tabs)/goals/[id].tsx` | goal uuid | `/goals/:id` |
| `app/add-friend/[username].tsx` | username | `/add-friend/:code` |
| `app/assistant/[id].tsx` | persona `atlas`/`solon` (`app/assistant/[id].tsx:4924`, `app/solon-call.tsx:421`) | `/assistant/atlas` (intended, not personal) |
| `app/bank-account/[id].tsx`, `credit-card/[id]`, `credit-card/manual/[id]`, `debit-card/[id]`, `debit-card/manual/[id]` | account ids (`app/debit-card/[id].tsx:178`, `app/credit-card/[id].tsx:334`) | `:id` (uuid) |
| `app/challenge-chat/[id]`, `challenges/[id]`, `goal-chat/[id]`, `goal-journal/[id]` | row uuids | `:id` |
| `app/family/chore/[id]`, `family/monitor/[linkId]` | row ids (`app/family/index.tsx:126,983`) | `:id` |
| `app/join-challenge/[code]`, `join-goal/[code]`, `join-split/[code]`, `join/[code]`, `web-audit/[code]` | invite / audit codes | `:code` |
| `app/shopping-lists/[id].tsx` | uuid or literal `new` (`app/shopping-lists/index.tsx:29`) | `:id` or `/shopping-lists/new` |
| `app/split-bill/[id]`, `assign/[id]`, `edit/[id]`, `person/[participantId]`, `proof/[participantId]` | bill / participant ids (`app/_layout.tsx:374,408`; `app/split-bill/[id].tsx:682,1129`) | `:id` |
Residual [I]: a pure-letter non-uuid value under a non-handle parent (e.g. a letters-only nanoid, or an unmatched `+not-found` path such as `/u/alice_smith`) would pass through. Tests: `__tests__/screenTimer.test.ts:9-46`, `__tests__/analyticsPrivacy.test.ts:43-69`, SQL twin parity `__tests__/posthogLaunch.test.ts:40-113`.

### 4.4 Other route-bearing props [V]
- `paywall_viewed.route` uses a different, weaker normaliser `routePatternFrom` (`components/ProPaywallModal.tsx:100-107`: masks only uuid / numeric segments). The paywall is not mounted on handle/code routes (rendered from 14 files, none of them add-friend/join/web-audit), so exposure is theoretical; still a duplicate implementation.
- `feature_tour_closed.route`, `whats_new_closed.route`, `weekly_sts_intro_closed.route` come from slide metadata (`app/(tabs)/index.tsx:1295-1342`), static strings [I].
- `notification_opened.destination` is a static label; `action` is raw `data.action` clipped (`lib/notificationTap.ts:271-283`).
- Registry rule `/shopping-lists/[id]` (`lib/analyticsFeatures.json` screens) never matches a runtime pathname; harmless because `/shopping-lists` covers it.

### 4.5 Semantics caveats
- Redirect / splash screens count as `$screen` views (no minimum dwell on `$screen`) [V for code; I for which redirects happen].
- Mount-time events carry the previous `$screen_name` (headline 9).
- A resume produces both `$screen` (resumed) and `Application Became Active` [V].

---

## 5. Touch autocapture

### 5.1 Config [V]
`lib/posthogAutocapture.ts:5-15`: `captureScreens:false`, `captureTouches:true`, `propsToCapture:['testID','ph-label']`, `ignoreLabels:['PostHogProvider']`; defaults kept: `customLabelProp 'ph-label'`, `noCaptureProp 'ph-no-capture'`, `maxElementsCaptured 20`. Applied at `app/_layout.tsx:1390-1393`.

### 5.2 Mechanics (`posthog-react-native/dist/autocapture.js`, `PostHogProvider.js`) [V]
- Root `View` with `onTouchEndCapture` -> fires on **every touch end**, including the end of a scroll or swipe; there is no tap/press discrimination.
- Walks fibers from the touched host element upwards; host fibers (string elementType) have no name and are skipped unless they carry `ph-label`; composite fibers are labelled by `ph-label`, else `displayName`, else function `name`.
- Each element: `tag_name` (sanitised to `[a-z0-9-]`), `attr__testID`, `attr__ph-label`; then each element's tag_name is overwritten by the nearest OUTER `attr__ph-label` (inner children inherit an ancestor's label).
- Event: `$autocapture`, `$event_type:'touch'`, `$elements`, `$touch_x`, `$touch_y`, plus super/session/common props (`posthog-core.js:213-227`). No `feature` stamp.
- `ph-no-capture` is used 0 times, so no element is excluded.

### 5.3 Counts [V]
- `ph-label`: 236 occurrences in app/components (non-test), ~211 distinct static values + 7 dynamic expressions; some labels reused on different surfaces (e.g. `goals.create`, `goals.join`, `home.retry`, `promo-banner.keep`).
- `testID`: 521 occurrences, 95 dynamic (`testID={...}`), many embedding row ids, user ids, dates, categories (list in section 0.4).
- Pressable/TouchableOpacity/TouchableHighlight JSX openings: 1506 => roughly 15% of tappables are labelled.

### 5.4 Interpretability / noise [I]
- Metro's default minifier config has no `keep_fnames` (`node_modules/metro-config/src/defaults/index.js:113-129`; `metro.config.js` does not override; `@expo/metro-config` has no keep_fnames). Module factories make component functions non-top-level, so custom component names are likely mangled in release bundles; unlabelled taps then read as `View`/`Text`/single letters. The dashboard helper `elementLabelFromChain` falls back to "first non-generic component name" (`__tests__/posthogLaunch.test.ts:123-175`), which would be noise in production. Verify against `elements_chain` in PostHog.
- Duplicates: most explicit `*_tapped` / `*_clicked` builders sit in handlers whose element also has a ph-label (e.g. `components/FirstWinsCard.tsx:248-269`), so one tap = `$autocapture` + explicit event.
- Volume: every scroll release is an event (ingest cost, and the "rapid taps" de-dup in `__tests__/posthogLaunch.test.ts:264` only addresses repeated taps).

---

## 6. Feature registry (`lib/analyticsFeatures.ts`, `lib/analyticsFeatures.json`) [V]
- 16 areas, 40 features, 310 event mappings, 77 screen prefix rules, 5 ignored screens; `other` maps nothing.
- All 253 event names in `lib/analytics.ts` and all 45 direct-`track()` names are mapped. `$screen`, `$autocapture`, `$identify`, `$set` are not in `events` (handled by screen rules / not stamped). `Application *` mapped to `platform` for HogQL only (the client never stamps SDK events).
- Longest-prefix match; `/x-` and `/x/` are open prefixes (`lib/analyticsFeatures.ts:49-62`).
- Questionable mappings (semantics, low): `copy_mode_active -> budgets`, `screen_time -> platform`, `/join -> referral` even though `app/join/[code].tsx` also carries goal/split/challenge invites.

---

## 7. Events that cannot fire (feature unavailable in code) [V]
Analytics builders with zero callers: `onboardingMoneySourcesSelected` (226), `onboardingLoginExit` (248), `subscriptionCancelled` (735), `onboardingAskAtlas` (813), `onboardingAtlasAutostart` (818), `onboardingAffordabilityAutostart` (824), `budgetViewed` (834), `auditViewed` (835), `smartImportCompleted` (867), `goalCoachFeedback` (1219). Also `signUp` (208) and `activated` (288) builders are unused, but those event names fire via `markSignUpOnce` / `markActivatedOnce`. Indirect callers exist for `friendsOpened/friendRequestSent/friendsUsed` (`lib/friendsTracking.ts:79-89`), `insightActionTapped` (`hooks/useInsightAction.ts:37`), `smartImportStarted?.` (`lib/plan/statementScan.ts:182`).
`markActivatedOnce` comment (`lib/analytics.ts:1242-1243`) still names "completes a smart import", which no current caller passes; historical `first_action='smart_import'` rows are legacy.
Server-side name collision: `supabase/functions/_shared/revenueCatAnalytics.ts:96,104` emits `subscription_started` / `subscription_cancelled` from the RevenueCat webhook. Client `subscription_started` (`lib/analytics.ts:724-734`, callers `components/ProPaywallModal.tsx:422`, `components/onboarding/OfferStep.tsx:158`) uses the same name; deploy status of the webhook is not verified here.

---

## 8. Earlier audit (docs/audits/full-system-audit-2026-10-09/REPORT.md, stale checkout) leads re-checked
| Lead | Result |
|---|---|
| "PostHog has no OS on app events" (REPORT.md:179) | **Confirmed in code**; root cause = expo-device not installed (section 1.4). |
| "excess `$set`" noise (REPORT.md:1094) | **Root cause found**: `identifyUser` stamps a fresh `first_seen_at` each call (`lib/analytics.ts:71`), defeating the SDK dedupe hash. |
| "a person is a device/install" (REPORT.md:167) | **Consistent**: identified_only + first-launch `setPersonProps` turns every install into a person (headline 10). |
| "`activated` is mostly one Atlas message" (REPORT.md:181,332) | **Code confirms** `atlas_message` is an activation trigger (`app/assistant/[id].tsx:3023`); data share not re-measured. |
| "`subscription_started` stops on 29 Jun" (REPORT.md:177) | Not in core scope; client builder is wired to two call sites; note the server-side same-name event (section 7). Needs the paywall/purchase agent. |
| "screen path with raw 'link is invalid or has expired'" (REPORT.md:1116) | Current `normalizeScreenPath` would turn a segment with spaces into `:id`; the row is likely historical (pre-normaliser) [I]. |
| "105 of 302 events never fired" (REPORT.md:67) | 10 event names here cannot fire at all (section 7) = "feature unavailable", distinct from "no observed use". |

---

## 9. Open questions for the data phase
1. Does any `$os_name`/`$os` appear on events at all (expect none)? Is there any other platform proxy (`$app_namespace`, screen size) good enough?
2. How many events per week are `$autocapture` vs custom, and what share of `$autocapture` `tag_name`s are single letters / generic names in release builds?
3. Do any `$autocapture` `attr__testID` values contain uuids (`family-add-friend-`, `activity-row-`, `memory-row-`)?
4. Is the RevenueCat webhook (`supabase/functions/revenuecat-webhook`) deployed and capturing to PostHog? If yes, how is client vs server `subscription_started` separated?
5. `sign_up` by `method` vs Supabase confirmed email sign-ups since 23 Sep (onboarding email path).
6. Batch loss: any evidence of PostHog ingestion errors/outages (gaps) since launch? The client has no counter for dropped batches or queue overflow.
7. Which native builds were shipped while `POSTHOG_HOST`/`POSTHOG_PROJECT_TOKEN` were exempt (`scripts/check-env.js:70-82`)? Do those build numbers appear in PostHog at all?

---

## Appendix A. Event catalog (generated from lib/analytics.ts + grep of call sites; fires_on marked name-inferred unless verified)

| event | call sites | fires_on | notes |
|---|---|---|---|
| `sign_up` | lib/analytics.ts:1287 (markSignUpOnce) <- app/(auth)/signup.tsx:84 (email, after signUp() returns no error) and context/AuthContext.tsx:527 (trackSignUpIfNew on SIGNED_IN); Analytics.signUp lib/analytics.ts:208 has no caller | server_success (account row created; email path is pre-verification) | props method + $set_once{signed_up_at, signup_method}; once per INSTALL (AsyncStorage analytics:signup_v1, lib/analytics.ts:1271, never cleared) so a 2nd account on a device never fires; onboarding email signup (components/onboarding/plan/screens/SavePlanScreen.tsx:276) does not call markSignUpOnce and relies on trackSignUpIfNew 60s created_at vs last_sign_in_at window (lib/analytics.ts:1318) -> likely missed when the confirm link is opened >60s later (inferred); $set_once is dropped when the event is personless |
| `sign_in` | context/AuthContext.tsx:628, context/AuthContext.tsx:702, context/AuthContext.tsx:728 | server_success | def lib/analytics.ts:209; no props; after signInWithPassword / signInWithIdToken(apple) / Google exchangeCodeForSession succeed (context/AuthContext.tsx:628,702,728); also fires for brand-new OAuth users, so sign_in != returning user; not fired for confirm-link or restored sessions; may be captured just before $identify (merged) |
| `sign_out` | context/AuthContext.tsx:741 | intent | def lib/analytics.ts:210; no props; fires at the start of signOut() before supabase.signOut and before posthog.reset (context/AuthContext.tsx:741), so it is attributed to the user; server-side/expired sign-outs only reset (context/AuthContext.tsx:468) and emit nothing |
| `email_change_requested` | components/ChangeEmailSheet.tsx:163 | intent (name-inferred) | def lib/analytics.ts:212; no props |
| `onboarding_started` | components/onboarding/plan/PlanOnboardingFlow.tsx:243 | unknown | def lib/analytics.ts:219; sends: flow_variant, flow_version |
| `onboarding_completed` | components/onboarding/plan/PlanOnboardingFlow.tsx:920 | unknown | def lib/analytics.ts:220; sends: ...props, flow_variant, flow_version (spread type: living_situation, primary_goal) |
| `onboarding_step_completed` | components/onboarding/plan/PlanOnboardingFlow.tsx:366 | unknown | def lib/analytics.ts:222; sends: step, flow_variant, flow_version |
| `onboarding_drop_off` | components/onboarding/plan/PlanOnboardingFlow.tsx:373 | unknown | def lib/analytics.ts:224; sends: ...props, flow_variant, flow_version (spread type: step) |
| `onboarding_swipe_answered` | components/onboarding/plan/PlanOnboardingFlow.tsx:1073 | unknown | def lib/analytics.ts:225; sends: ...props, flow_variant, flow_version (spread type: card, index, answer, method) |
| `onboarding_money_sources_selected` | NO CALLER for Analytics.onboardingMoneySourcesSelected (defined lib/analytics.ts:226) | intent (name-inferred) | def lib/analytics.ts:226; sends: sources, derived_mode, flow_variant, flow_version |
| `onboarding_step_viewed` | components/onboarding/plan/PlanOnboardingFlow.tsx:352 | exposure (name-inferred) | def lib/analytics.ts:236; sends: ...props, flow_variant, flow_version (spread type: step, index, pre_auth) |
| `onboarding_reveal_viewed` | components/onboarding/plan/PlanOnboardingFlow.tsx:353 | exposure (name-inferred) | def lib/analytics.ts:240; sends: ...props, flow_variant, flow_version (spread type: framing, has_rent, has_overdraft, has_spends) |
| `signup_prompt_viewed` | components/onboarding/plan/PlanOnboardingFlow.tsx:354 | exposure (name-inferred) | def lib/analytics.ts:243; sends: flow_variant, flow_version |
| `signup_method_selected` | components/onboarding/plan/screens/SavePlanScreen.tsx:249, components/onboarding/plan/screens/SavePlanScreen.tsx:274 | intent (name-inferred) | def lib/analytics.ts:244; sends: ...props, flow_variant, flow_version (spread type: method) |
| `onboarding_login_exit` | NO CALLER for Analytics.onboardingLoginExit (defined lib/analytics.ts:248) | unknown | def lib/analytics.ts:248; sends: ...props, flow_variant, flow_version (spread type: step_id) |
| `onboarding_spend_scan_started` | components/onboarding/plan/PlanOnboardingFlow.tsx:812 | unknown | def lib/analytics.ts:252; sends: ...props, flow_variant, flow_version (spread type: screenshots) |
| `onboarding_spend_scan_finished` | components/onboarding/plan/PlanOnboardingFlow.tsx:768 | unknown | def lib/analytics.ts:254; sends: ...props, flow_variant, flow_version (spread type: outcome, rows, seconds) |
| `onboarding_spend_typed` | components/onboarding/plan/PlanOnboardingFlow.tsx:1479 | unknown | def lib/analytics.ts:256; sends: flow_variant, flow_version |
| `onboarding_spend_skipped` | components/onboarding/plan/PlanOnboardingFlow.tsx:1199 | dismissal (name-inferred) | def lib/analytics.ts:258; sends: flow_variant, flow_version |
| `onboarding_spends_saved` | components/onboarding/plan/PlanOnboardingFlow.tsx:915 | unknown | def lib/analytics.ts:260; sends: ...props, flow_variant, flow_version (spread type: count, scanned, typed) |
| `onboarding_reminder_step` | components/onboarding/ReminderStep.tsx:82 | unknown | def lib/analytics.ts:264; sends: ...props, flow_variant, flow_version (spread type: action, state) |
| `onboarding_offer` | components/onboarding/OfferStep.tsx:71, components/onboarding/OfferStep.tsx:74 | unknown | def lib/analytics.ts:269; sends: ...props, flow_variant, flow_version (spread type: action, kind, trial_days, reason) |
| `income_mode_changed` | hooks/useIncomeMode.ts:245 | unknown | def lib/analytics.ts:277; passthrough: from, to, surface |
| `copy_mode_active` | hooks/useIncomeMode.ts:156 | exposure (once per JS process per resolved mode) | def lib/analytics.ts:283; passthrough: income_mode, non_salary_copy; hooks/useIncomeMode.ts:153-160; comment says once per session but it is per app process/mode change, not per PostHog session |
| `activated` | lib/analytics.ts:1253 (markActivatedOnce) <- app/assistant/[id].tsx:3023 (atlas_message), app/assistant/[id].tsx:2927, app/solon-call.tsx:1023, app/(tabs)/goals/new.tsx:412, components/QuickExpenseModal.tsx:440/551/639, lib/afterExpenseLogged.ts:61, lib/scanTransactions.ts:531, lib/balanceCheckInSave.ts:114, components/onboarding/plan/PlanOnboardingFlow.tsx:917; Analytics.activated lib/analytics.ts:288 has no caller | local_success (first value moment per install) | props first_action + $set_once{activated_at, activation_action}; flag set BEFORE capture and scoped to the install (ACTIVATED_FLAG_KEY), not the user: reinstall re-fires for an old user, 2nd account never fires; sending one Atlas message counts; smart_import first_action no longer reachable |
| `transaction_logged` | app/assistant/[id].tsx:1841, components/QuickExpenseModal.tsx:437, components/QuickExpenseModal.tsx:545, components/QuickExpenseModal.tsx:635 (+1 more) | unknown | def lib/analytics.ts:294; sends: category, amount_band, currency, surface, entry, named, backdated; ALSO fired by direct track() at lib/afterExpenseLogged.ts:33 (second builder); amount_band is currency-blind (lib/analytics.ts:49-57); currency is sent alongside here |
| `log_sheet_opened` | components/QuickExpenseModal.tsx:245 | view (name-inferred) | def lib/analytics.ts:316; passthrough: entry |
| `transaction_log_undone` | components/ExpenseLoggedToast.tsx:188 | unknown | def lib/analytics.ts:318; passthrough: entry |
| `pot_created` | components/PotBottomSheet.tsx:132 | unknown | def lib/analytics.ts:319; no props |
| `shake_to_log_toggled` | app/profile/app-security.tsx:121 | unknown | def lib/analytics.ts:322; passthrough: enabled, source |
| `shake_to_log_triggered` | app/_layout.tsx:861 | unknown | def lib/analytics.ts:324; no props |
| `private_widgets_toggled` | app/profile/app-security.tsx:147 | unknown | def lib/analytics.ts:327; passthrough: enabled |
| `quick_expense_recent_chip_tapped` | components/QuickExpenseModal.tsx:353 | intent (name-inferred) | def lib/analytics.ts:330; passthrough: filled_amount |
| `quick_expense_category_suggested` | components/QuickExpenseModal.tsx:339 | unknown | def lib/analytics.ts:332; passthrough: source |
| `pot_deposited` | app/(tabs)/spending.tsx:569 | unknown | def lib/analytics.ts:334; sends: amount_band; currency-blind band, no currency prop |
| `pot_withdrawn` | app/(tabs)/spending.tsx:487, app/(tabs)/spending.tsx:501 | unknown | def lib/analytics.ts:336; sends: amount_band, reason; currency-blind band, no currency prop |
| `goal_created` | app/(tabs)/goals/new.tsx:391 | unknown | def lib/analytics.ts:338; sends: props && { is_shared: props.is_shared, has_target_date: props.has_target_date, t (type: is_shared, has_target_date, target_amount, priority); currency-blind band, no currency prop |
| `goal_priority_set` | app/(tabs)/goals/[id].tsx:607, app/(tabs)/goals/[id].tsx:1742 | unknown | def lib/analytics.ts:353; passthrough: priority, surface, at_creation |
| `goal_priority_changed` | app/(tabs)/goals/[id].tsx:608, app/(tabs)/goals/[id].tsx:1743 | unknown | def lib/analytics.ts:355; passthrough: from, to, surface |
| `goal_reserve_notice` | app/(tabs)/goals/new.tsx:481 | unknown | def lib/analytics.ts:362; passthrough: outcome, priority, reserved_per_day, required_per_day, days_left; PRIVACY: reserved_per_day and required_per_day are EXACT money amounts, unbanded (caller app/(tabs)/goals/new.tsx:481-487) |
| `goal_reserve_atlas_handoff` | app/(tabs)/goals/new.tsx:239 | unknown | def lib/analytics.ts:369; passthrough: outcome, priority |
| `goal_invite_shared` | app/(tabs)/goals/new.tsx:565 | unknown | def lib/analytics.ts:371; passthrough: invite_code; PRIVACY: ships invite_code, the bearer code that lets anyone join the goal (caller app/(tabs)/goals/new.tsx:565) |
| `event_created` | app/(tabs)/goals/new.tsx:402 | unknown | def lib/analytics.ts:390; sends: template, weeks_out, band_v, amount_band, priority; currency-blind band, no currency prop |
| `event_completed` | components/EventRecapCard.tsx:110 | unknown | def lib/analytics.ts:399; sends: funded_pct, had_leftover |
| `runway_created` | app/runway.tsx:164, components/RunwayWidget.tsx:145 | unknown | def lib/analytics.ts:411; sends: amount_band, days, has_reason, income_mode; currency-blind band, no currency prop |
| `runway_topup` | hooks/useRunway.ts:248 | unknown | def lib/analytics.ts:418; sends: amount_band; currency-blind band, no currency prop |
| `runway_completed` | hooks/useRunway.ts:179 | unknown | def lib/analytics.ts:420; passthrough: outcome, days, pct_left |
| `runway_abandoned` | hooks/useRunway.ts:271 | dismissal (name-inferred) | def lib/analytics.ts:422; passthrough: days, day_index |
| `runway_widget_viewed` | components/RunwayWidget.tsx:129 | exposure (name-inferred) | def lib/analytics.ts:424; passthrough: pace, days_left |
| `subscription_detected` | lib/subscriptionDetector.ts:323 | unknown | def lib/analytics.ts:426; no props |
| `sts_why_atlas_opened` | components/SafeToSpendWhySheet.tsx:187 | view (name-inferred) | def lib/analytics.ts:430; passthrough: weekly |
| `plan_day_created` | lib/spendPlanStore.ts:224 | unknown | def lib/analytics.ts:439; passthrough: source |
| `plan_day_cancelled` | lib/spendPlanStore.ts:311 | unknown | def lib/analytics.ts:440; no props |
| `plan_day_checkin_opened` | app/(tabs)/index.tsx:2356 | view (name-inferred) | def lib/analytics.ts:442; no props |
| `comeback_offered` | components/ComebackSheet.tsx:213 | exposure (name-inferred) | def lib/analytics.ts:444; passthrough: source |
| `comeback_started` | lib/spendPlanStore.ts:402 | unknown | def lib/analytics.ts:445; no props |
| `comeback_finished` | lib/spendPlanStore.ts:432 | unknown | def lib/analytics.ts:446; passthrough: kept, total |
| `challenge_created` | app/challenges/new.tsx:209 | unknown | def lib/analytics.ts:459; sends: template, days, member_target, cap_band; currency-blind band, no currency prop |
| `challenge_joined` | app/join-challenge/[code].tsx:127, app/challenges/index.tsx:83 | unknown | def lib/analytics.ts:471; passthrough: via, template |
| `challenge_day_result` | hooks/useChallenges.ts:202 | unknown | def lib/analytics.ts:473; passthrough: passed, self_reported, template |
| `challenge_completed` | hooks/useChallenges.ts:228 | unknown | def lib/analytics.ts:475; passthrough: members, completion_rate, template |
| `challenge_left` | hooks/useChallenges.ts:217 | dismissal (name-inferred) | def lib/analytics.ts:477; passthrough: day_index, template |
| `challenge_invite_shared` | app/challenges/new.tsx:218, components/InviteFriendsToChallengeSheet.tsx:95, components/InviteFriendsToChallengeSheet.tsx:112 | unknown | def lib/analytics.ts:479; passthrough: channel, count |
| `get_money_opened` | app/get-money.tsx:122 | view (name-inferred) | def lib/analytics.ts:486; sends: income_mode, source |
| `get_money_idea_tapped` | app/get-money.tsx:148, components/FindMoneyCard.tsx:41 | intent (name-inferred) | def lib/analytics.ts:491; passthrough: section, idea_id |
| `atlas_find_money_used` | app/assistant/[id].tsx:3754 | unknown | def lib/analytics.ts:495; passthrough: income_mode, has_high_goal |
| `atlas_chat_opened` | app/assistant/[id].tsx:1864 | view (name-inferred) | def lib/analytics.ts:499; passthrough: persona |
| `atlas_message_sent` | app/assistant/[id].tsx:3019 | unknown | def lib/analytics.ts:500; passthrough: isPro, persona |
| `atlas_reply_received` | app/assistant/[id].tsx:2720 | unknown | def lib/analytics.ts:504; passthrough: persona, responseType, wordCount, sentenceCount, verdict |
| `atlas_limit_reached` | app/assistant/[id].tsx:2253, app/assistant/[id].tsx:3545, app/assistant/[id].tsx:3926 | failure (name-inferred) | def lib/analytics.ts:512; no props |
| `scan_gift_shown` | app/(tabs)/index.tsx:1609 | exposure (name-inferred) | def lib/analytics.ts:517; no props |
| `scan_gift_used` | app/(tabs)/index.tsx:1636 | unknown | def lib/analytics.ts:518; no props |
| `scan_gift_dismissed` | app/(tabs)/index.tsx:1630 | dismissal (name-inferred) | def lib/analytics.ts:519; no props |
| `roast_prompt_shown` | app/(tabs)/index.tsx:1517 | exposure (name-inferred) | def lib/analytics.ts:527; no props |
| `roast_prompt_dismissed` | app/(tabs)/index.tsx:1717 | dismissal (name-inferred) | def lib/analytics.ts:528; no props |
| `roast_opened` | app/assistant/[id].tsx:3880, app/(tabs)/index.tsx:1724 | view (name-inferred) | def lib/analytics.ts:530; passthrough: source |
| `roast_too_thin` | app/assistant/[id].tsx:3887 | unknown | def lib/analytics.ts:532; passthrough: transactions |
| `roast_level_chosen` | app/assistant/[id].tsx:3967 | unknown | def lib/analytics.ts:538; passthrough: source, level |
| `roast_completed` | app/assistant/[id].tsx:2810 | unknown | def lib/analytics.ts:540; no props |
| `roast_scan_cta_tapped` | app/assistant/[id].tsx:4040 | intent (name-inferred) | def lib/analytics.ts:541; no props |
| `roast_budget_cta_tapped` | app/assistant/[id].tsx:4022 | intent (name-inferred) | def lib/analytics.ts:542; no props |
| `roast_swaps_cta_tapped` | app/assistant/[id].tsx:4032 | intent (name-inferred) | def lib/analytics.ts:543; no props |
| `solon_character_picker_opened` | components/SolonCharacterPicker.tsx:250 | view (name-inferred) | def lib/analytics.ts:559; passthrough: source, current |
| `solon_character_set` | hooks/useSolonCharacter.ts:115 | unknown | def lib/analytics.ts:561; passthrough: character, source |
| `solon_reply_shared` | app/assistant/[id].tsx:5398 | unknown | def lib/analytics.ts:563; passthrough: character, target, kind |
| `character_voice_played` | app/solon-call.tsx:711, components/VoicePlaybackButton.tsx:74 | unknown | def lib/analytics.ts:565; passthrough: character, surface |
| `solon_call_started` | app/solon-call.tsx:1022 | unknown | def lib/analytics.ts:573; passthrough: is_free_call |
| `solon_call_ended` | app/solon-call.tsx:1106 | unknown | def lib/analytics.ts:575; passthrough: duration_sec, turns, error_count, end_reason, is_free_call |
| `solon_call_blocked` | app/(tabs)/index.tsx:2409, app/_layout.tsx:272, app/_layout.tsx:280 | failure (name-inferred) | def lib/analytics.ts:582; passthrough: reason |
| `solon_free_call_offered` | app/assistant/[id].tsx:1140 | exposure (name-inferred) | def lib/analytics.ts:590; no props |
| `solon_free_call_taken` | app/assistant/[id].tsx:1887, app/(tabs)/index.tsx:2414, app/(tabs)/chat.tsx:378 | unknown | def lib/analytics.ts:591; no props |
| `solon_free_call_badge_shown` | app/(tabs)/chat.tsx:345 | exposure (name-inferred) | def lib/analytics.ts:592; no props |
| `solon_free_call_started` | app/(tabs)/chat.tsx:377 | unknown | def lib/analytics.ts:593; no props |
| `atlas_memory_prompt_shown` | hooks/useAtlasMemoryPrompt.ts:91 | exposure (name-inferred) | def lib/analytics.ts:599; no props |
| `atlas_memory_prompt_answered` | hooks/useAtlasMemoryPrompt.ts:116, hooks/useAtlasMemoryPrompt.ts:130, hooks/useAtlasMemoryPrompt.ts:138 | unknown | def lib/analytics.ts:600; sends: answer |
| `first_home_visit` | app/(tabs)/index.tsx:769 | unknown | def lib/analytics.ts:610; passthrough: new_account |
| `first_wins_card_shown` | components/FirstWinsCard.tsx:207 | exposure (name-inferred) | def lib/analytics.ts:611; passthrough: initial_progress |
| `first_wins_row_tapped` | components/FirstWinsCard.tsx:248, components/FirstWinsCard.tsx:255, components/FirstWinsCard.tsx:262, components/FirstWinsCard.tsx:269 | intent (name-inferred) | def lib/analytics.ts:614; passthrough: row |
| `first_wins_row_completed` | components/FirstWinsCard.tsx:208, components/FirstWinsCard.tsx:217, components/FirstWinsCard.tsx:221, components/FirstWinsCard.tsx:225, components/FirstWinsCard.tsx:229 | unknown | def lib/analytics.ts:616; passthrough: row |
| `first_wins_completed` | components/FirstWinsCard.tsx:237 | unknown | def lib/analytics.ts:618; no props |
| `feature_tour_shown` | app/(tabs)/index.tsx:1068 | exposure (name-inferred) | def lib/analytics.ts:623; passthrough: mode |
| `feature_tour_closed` | app/(tabs)/index.tsx:1306 | dismissal (name-inferred) | def lib/analytics.ts:625; passthrough: reason, slide_id, route, mode |
| `whats_new_shown` | app/(tabs)/index.tsx:1091 | exposure (name-inferred) | def lib/analytics.ts:631; passthrough: version |
| `whats_new_closed` | app/(tabs)/index.tsx:1336 | dismissal (name-inferred) | def lib/analytics.ts:632; passthrough: reason, version, slide_id, route |
| `weekly_sts_intro_shown` | app/(tabs)/index.tsx:2311 | exposure (name-inferred) | def lib/analytics.ts:639; no props |
| `weekly_sts_intro_closed` | app/(tabs)/index.tsx:1324 | dismissal (name-inferred) | def lib/analytics.ts:640; passthrough: reason, slide_id, route |
| `coach_empty_prompt_tapped` | app/assistant/[id].tsx:3677, app/assistant/[id].tsx:3685, app/assistant/[id].tsx:3727 | intent (name-inferred) | def lib/analytics.ts:649; passthrough: chip, position, persona |
| `chat_retry_tapped` | app/assistant/[id].tsx:3700 | intent (name-inferred) | def lib/analytics.ts:653; passthrough: persona |
| `log_sheet_scan_tapped` | components/QuickExpenseModal.tsx:792 | intent (name-inferred) | def lib/analytics.ts:656; no props |
| `scan_upsell_tapped` | components/QuickExpenseModal.tsx:787 | intent (name-inferred) | def lib/analytics.ts:659; passthrough: surface |
| `coach_message_tapped` | app/(tabs)/chat.tsx:360 | intent (name-inferred) | def lib/analytics.ts:668; no props |
| `coach_call_tapped` | app/(tabs)/index.tsx:2406, app/(tabs)/chat.tsx:370 | intent (name-inferred) | def lib/analytics.ts:673; passthrough: source |
| `paywall_viewed` | components/ProPaywallModal.tsx:197 | exposure (name-inferred) | def lib/analytics.ts:692; sends: ...props, offering (spread type: trigger, route, arm, offering, offering_status, has_student_package, default_package); route via routePatternFrom (components/ProPaywallModal.tsx:100-107), a second weaker normaliser that only masks uuid/numeric segments |
| `pro_gate_viewed` | components/ProUpsellSheet.tsx:116, components/score/BreakdownLocked.tsx:366, components/ProGate.tsx:60 | exposure (name-inferred) | def lib/analytics.ts:705; passthrough: gated_feature |
| `uk_tax_card_hidden` | app/(tabs)/index.tsx:901 | unknown | def lib/analytics.ts:708; no props |
| `purchases_restored` | app/customer-center.tsx:274, app/customer-center.tsx:295, app/upgrade.tsx:63, components/ProPaywallModal.tsx:471, components/ProPaywallModal.tsx:486 | unknown | def lib/analytics.ts:717; passthrough: surface, result |
| `subscription_started` | components/ProPaywallModal.tsx:422, components/onboarding/OfferStep.tsx:158 | unknown | def lib/analytics.ts:724; sends: product_id, arm, offering, trigger, trial_length, plan, paid_intro; DUPLICATE NAME: supabase/functions/_shared/revenueCatAnalytics.ts:96 emits server-side subscription_started from the RevenueCat webhook (deterministic uuid, store timestamp); client + server would double count if both run; deploy status unverified |
| `subscription_cancelled` | NO CALLER for Analytics.subscriptionCancelled (defined lib/analytics.ts:735) | unknown | def lib/analytics.ts:735; no props; client builder has no caller; the RevenueCat webhook helper uses the same name server-side (supabase/functions/_shared/revenueCatAnalytics.ts:104) |
| `free_trial_started` | components/ProPaywallModal.tsx:438, components/onboarding/OfferStep.tsx:169, lib/referralOfferRedeem.ts:60 | unknown | def lib/analytics.ts:736; sends: ...props, offering (spread type: arm, trigger, trial_length) |
| `pro_welcome_shown` | components/pro/ProWelcomeHost.tsx:170 | exposure (name-inferred) | def lib/analytics.ts:745; sends: trigger, arm |
| `pro_welcome_dismissed` | components/pro/ProWelcomeHost.tsx:180 | dismissal (name-inferred) | def lib/analytics.ts:747; passthrough: trigger, action |
| `subscription_cancelled_survey` | lib/exitSurvey.ts:48 | unknown | def lib/analytics.ts:751; passthrough: reason, detail, was_pro; PRIVACY: detail = user free text for Other (lib/exitSurvey.ts:39-52), unscrubbed |
| `account_deletion_survey` | lib/exitSurvey.ts:54 | unknown | def lib/analytics.ts:753; passthrough: reason, detail, was_pro; PRIVACY: detail = user free text (lib/exitSurvey.ts:39-58), unscrubbed |
| `subscription_cancel_intent` | app/customer-center.tsx:101, app/customer-center.tsx:133 | intent (name-inferred) | def lib/analytics.ts:757; passthrough: source |
| `retention_save_shown` | app/customer-center.tsx:194, app/(tabs)/profile.tsx:460 | exposure (name-inferred) | def lib/analytics.ts:771; passthrough: flow, reason, card_id, has_fix, has_offer |
| `retention_save_action` | app/customer-center.tsx:208, app/(tabs)/profile.tsx:473 | unknown | def lib/analytics.ts:778; passthrough: flow, reason, card_id, action |
| `retention_grant_result` | app/customer-center.tsx:232 | unknown | def lib/analytics.ts:784; passthrough: flow, reason, status, days |
| `pmf_survey_shown` | app/(tabs)/index.tsx:1231 | exposure (name-inferred) | def lib/analytics.ts:797; no props |
| `pmf_survey_answered` | lib/pmfSurvey.ts:102 | unknown | def lib/analytics.ts:798; passthrough: answer, has_reason, activation_action, days_since_activation |
| `pmf_survey_dismissed` | lib/pmfSurvey.ts:147 | dismissal (name-inferred) | def lib/analytics.ts:804; no props |
| `aha_cta_shown` | components/AIWhisper.tsx:288 | exposure (name-inferred) | def lib/analytics.ts:809; no props |
| `aha_cta_tapped` | components/AIWhisper.tsx:295 | intent (name-inferred) | def lib/analytics.ts:810; no props |
| `onboarding_ask_atlas` | NO CALLER for Analytics.onboardingAskAtlas (defined lib/analytics.ts:813) | unknown | def lib/analytics.ts:813; no props |
| `onboarding_atlas_autostart` | NO CALLER for Analytics.onboardingAtlasAutostart (defined lib/analytics.ts:818) | unknown | def lib/analytics.ts:818; no props |
| `onboarding_affordability_autostart` | NO CALLER for Analytics.onboardingAffordabilityAutostart (defined lib/analytics.ts:824) | unknown | def lib/analytics.ts:824; no props |
| `insight_streak_milestone` | components/AIWhisper.tsx:254 | unknown | def lib/analytics.ts:827; sends: days |
| `logging_streak_milestone` | lib/loggingStreak.ts:103 | unknown | def lib/analytics.ts:830; sends: days |
| `dashboard_viewed` | app/(tabs)/index.tsx:1749 | exposure (name-inferred) | def lib/analytics.ts:833; no props |
| `budget_viewed` | NO CALLER for Analytics.budgetViewed (defined lib/analytics.ts:834) | exposure (name-inferred) | def lib/analytics.ts:834; no props |
| `audit_viewed` | NO CALLER for Analytics.auditViewed (defined lib/analytics.ts:835) | exposure (name-inferred) | def lib/analytics.ts:835; no props |
| `statement_exported` | components/ExportModal.tsx:305 | unknown | def lib/analytics.ts:836; passthrough: range |
| `dashboard_layout_changed` | lib/dashboardLayout.ts:479, hooks/useDashboardLayout.ts:260, hooks/useDashboardLayout.ts:287, hooks/useDashboardLayout.ts:302, hooks/useDashboardLayout.ts:322 (+2 more) | unknown | def lib/analytics.ts:838; passthrough: action |
| `dashboard_layout_mode_applied` | hooks/useDashboardLayout.ts:116, hooks/useDashboardLayout.ts:387 | unknown | def lib/analytics.ts:847; passthrough: income_mode, was_default |
| `money_personality_viewed` | app/money-personality.tsx:345 | exposure (name-inferred) | def lib/analytics.ts:849; no props |
| `money_form_score_viewed` | app/money-personality.tsx:351 | exposure (name-inferred) | def lib/analytics.ts:850; passthrough: band, confidence |
| `money_form_recomputed` | app/money-personality.tsx:280 | unknown | def lib/analytics.ts:852; passthrough: band, has_score |
| `money_form_atlas_deep_dive` | app/money-personality.tsx:171, app/money-personality.tsx:866 | unknown | def lib/analytics.ts:857; passthrough: section |
| `money_form_metric_explained` | app/money-personality.tsx:473 | unknown | def lib/analytics.ts:861; passthrough: metric, has_score |
| `smart_import_started` | lib/plan/statementScan.ts:182 | unknown | def lib/analytics.ts:865; passthrough: source |
| `smart_import_completed` | NO CALLER for Analytics.smartImportCompleted (defined lib/analytics.ts:867) | unknown | def lib/analytics.ts:867; passthrough: source, transaction_count, subscriptions_detected |
| `giveaway_entry_shown` | app/(tabs)/index.tsx:1202 | exposure (name-inferred) | def lib/analytics.ts:881; no props |
| `giveaway_entry_dismissed` | app/(tabs)/index.tsx:1153 | dismissal (name-inferred) | def lib/analytics.ts:882; no props |
| `giveaway_entered` | components/giveaway/GiveawayEntryCard.tsx:101 | unknown | def lib/analytics.ts:883; passthrough: colour, first_time |
| `giveaway_hub_opened` | app/(tabs)/index.tsx:1174, app/giveaway/index.tsx:181 | view (name-inferred) | def lib/analytics.ts:884; passthrough: source |
| `giveaway_invite_tapped` | app/(tabs)/index.tsx:1169, app/giveaway/index.tsx:215 | intent (name-inferred) | def lib/analytics.ts:885; passthrough: source |
| `giveaway_leaderboard_viewed` | app/giveaway/index.tsx:187, app/giveaway/leaderboard.tsx:87 | exposure (name-inferred) | def lib/analytics.ts:886; passthrough: rank, participants |
| `giveaway_quest_tapped` | app/giveaway/index.tsx:222 | intent (name-inferred) | def lib/analytics.ts:888; passthrough: code |
| `referral_link_shared` | lib/referral.ts:521, lib/referral.ts:570, lib/referral.ts:615 | unknown | def lib/analytics.ts:889; passthrough: context, has_code |
| `referral_link_opened` | app/add-friend/[username].tsx:57 | view (name-inferred) | def lib/analytics.ts:891; passthrough: via |
| `referral_redeemed` | lib/referral.ts:368, lib/referral.ts:381 | unknown | def lib/analytics.ts:893; passthrough: reward_days, referrer_rewarded, source |
| `referral_offer_trial_detected` | lib/referralOfferRedeem.ts:58 | unknown | def lib/analytics.ts:898; passthrough: referred_by_linked |
| `referral_redeem_failed` | lib/referral.ts:343, lib/referral.ts:361 | failure (name-inferred) | def lib/analytics.ts:900; passthrough: reason |
| `referral_referrer_rewarded` | lib/referral.ts:439 | unknown | def lib/analytics.ts:902; passthrough: status, reward_days, referral_count |
| `referral_code_entered` | lib/referral.ts:257 | unknown | def lib/analytics.ts:909; passthrough: valid, kind |
| `web_audit_handoff` | app/_layout.tsx:1277, components/onboarding/plan/PlanOnboardingFlow.tsx:609, components/onboarding/plan/PlanOnboardingFlow.tsx:677, components/onboarding/plan/PlanOnboardingFlow.tsx:687, components/onboarding/plan/screens/SavePlanScreen.tsx:215 (+2 more) | unknown | def lib/analytics.ts:918; passthrough: stage, via |
| `creator_code_redeemed` | components/CreatorPromoCard.tsx:99 | unknown | def lib/analytics.ts:924; passthrough: code, status; ships the creator promo code itself (public marketing code) |
| `lifecycle_push_tapped` | app/_layout.tsx:452 | intent (lifecycle push tap) | def lib/analytics.ts:933; passthrough: touch; app/_layout.tsx:452; overlaps notification_opened for the same tap |
| `logging_reminder_set` | lib/loggingReminder.ts:211 | unknown | def lib/analytics.ts:938; passthrough: enabled, source, state |
| `balance_checkin_opened` | components/BalanceCheckInModal.tsx:169 | view (name-inferred) | def lib/analytics.ts:942; passthrough: source |
| `balance_checkin_saved` | lib/balanceCheckInSave.ts:117 | unknown | def lib/analytics.ts:944; passthrough: direction, source |
| `balance_checkin_labelled` | lib/balanceCheckInSave.ts:145 | unknown | def lib/analytics.ts:946; passthrough: category |
| `friend_request_card_shown` | components/dashboard/FriendRequestHomeCard.tsx:123 | exposure (name-inferred) | def lib/analytics.ts:951; passthrough: request_id, request_age_hours; request_id is a friend_requests row id shipped raw |
| `friend_request_responded` | hooks/useFriends.ts:280 | unknown | def lib/analytics.ts:953; passthrough: request_id, accepted, source, request_age_hours; request_id is a friend_requests row id shipped raw |
| `friends_opened` | NO CALLER for Analytics.friendsOpened (defined lib/analytics.ts:956) | view (name-inferred) | def lib/analytics.ts:956; passthrough: source |
| `friend_request_sent` | NO CALLER for Analytics.friendRequestSent (defined lib/analytics.ts:958) | unknown | def lib/analytics.ts:958; passthrough: source, result |
| `friends_used` | NO CALLER for Analytics.friendsUsed (defined lib/analytics.ts:960) | unknown | def lib/analytics.ts:960; passthrough: area, screen, friends |
| `notification_opened` | app/_layout.tsx:923 | intent (notification tap) | def lib/analytics.ts:964; passthrough: action, kind, cold_start, destination, touch_key; lib/notificationTap.ts:271-283: action (raw data.action clipped), kind, cold_start, destination (static label), touch_key (allowlisted) |
| `screen_time` | app/_layout.tsx:1160 | background, navigate (on leaving a screen) | def lib/analytics.ts:968; sends: ...props, screen_feature (spread type: screen, duration_ms, ended_by); lib/screenTimer.ts:80-121: screen normalised, duration clamped 300 ms..30 min, ended_by navigate/background; registry stamps feature=platform, real feature is screen_feature; modal overlays are not screens; time under the launch splash counts; lost on crash/kill in foreground |
| `deep_link_opened` | app/_layout.tsx:1224 | view (link open; same URL deduped 5 s) | def lib/analytics.ts:972; passthrough: path, utm_source, utm_medium, utm_campaign, touch_key; app/_layout.tsx:1220-1228; only allowlisted utm_source/utm_medium/utm_campaign/touch_key + normalised path (lib/deepLinkAttribution.ts:133-155); only fires when a link carries one of those params |
| `attribution_recorded` | lib/installAttributionCapture.ts:119 | unknown | def lib/analytics.ts:986; passthrough: source, medium, campaign, method, confidence, replaced_method, capture_lag_days, anonymous |
| `reminders_off_banner_shown` | components/dashboard/RemindersOffBanner.tsx:161 | exposure (name-inferred) | def lib/analytics.ts:996; no props |
| `reminders_off_banner_tapped` | components/dashboard/RemindersOffBanner.tsx:165, components/dashboard/RemindersOffBanner.tsx:170 | intent (name-inferred) | def lib/analytics.ts:997; passthrough: action |
| `affordability_check` | app/assistant/[id].tsx:2918 | unknown | def lib/analytics.ts:1006; passthrough: verdict, has_price, is_pro |
| `product_discovery_view` | app/assistant/[id].tsx:2970 | unknown | def lib/analytics.ts:1008; passthrough: query, count; PRIVACY: query = item_query/item_label parsed from the user chat (app/assistant/[id].tsx:2956,2970), free text |
| `product_card_tap` | app/assistant/[id].tsx:4474 | unknown | def lib/analytics.ts:1010; passthrough: retailer, fit_tag, sponsored |
| `affiliate_link_click` | app/assistant/[id].tsx:4276, app/assistant/[id].tsx:4479 | unknown | def lib/analytics.ts:1012; passthrough: retailer |
| `save_plan_created` | app/assistant/[id].tsx:4485 | unknown | def lib/analytics.ts:1014; sends: amount_band, weeks; currency-blind band, no currency prop |
| `merchant_nudge_shown` | components/MerchantNudgeCard.tsx:49 | exposure (name-inferred) | def lib/analytics.ts:1021; sends: category, est_saving_band; currency-blind band, no currency prop |
| `merchant_nudge_clicked` | components/MerchantNudgeCard.tsx:79 | intent (name-inferred) | def lib/analytics.ts:1023; passthrough: category |
| `merchant_nudge_dismissed` | components/MerchantNudgeCard.tsx:69, components/MerchantNudgeCard.tsx:74 | dismissal (name-inferred) | def lib/analytics.ts:1025; passthrough: category, reason |
| `habit_change_shown` | components/HabitChangeCard.tsx:77 | exposure (name-inferred) | def lib/analytics.ts:1031; passthrough: category, direction, severity, pct_change |
| `habit_change_explored` | components/HabitChangeCard.tsx:102 | unknown | def lib/analytics.ts:1033; passthrough: category, severity |
| `habit_change_dismissed` | components/HabitChangeCard.tsx:107 | dismissal (name-inferred) | def lib/analytics.ts:1035; passthrough: category, reason |
| `budget_rebalance_shown` | components/BudgetRebalanceCard.tsx:184 | exposure (name-inferred) | def lib/analytics.ts:1042; passthrough: change_count, bills_covered, goals_covered |
| `budget_rebalance_reviewed` | components/BudgetRebalanceCard.tsx:214 | unknown | def lib/analytics.ts:1044; passthrough: change_count |
| `split_bill_created` | app/split-bill/create.tsx:323 | unknown | def lib/analytics.ts:1054; passthrough: participant_count, even_split, direction |
| `receipt_scanned` | app/split-bill/scan.tsx:312 | unknown | def lib/analytics.ts:1056; passthrough: items |
| `expense_receipt_scanned` | hooks/useReceiptExpense.ts:103 | unknown | def lib/analytics.ts:1059; passthrough: surface |
| `receipt_tax_heuristic` | app/split-bill/scan.tsx:316 | unknown | def lib/analytics.ts:1061; passthrough: direction, currency, items |
| `receipt_tax_corrected` | app/split-bill/scan.tsx:412 | unknown | def lib/analytics.ts:1063; passthrough: direction, currency |
| `split_items_created` | app/split-bill/scan.tsx:991 | unknown | def lib/analytics.ts:1065; passthrough: count |
| `split_claim_made` | app/split-bill/scan.tsx:1296, app/split-bill/scan.tsx:1350 | unknown | def lib/analytics.ts:1069; sends: even |
| `split_finalized` | app/split-bill/scan.tsx:578 | unknown | def lib/analytics.ts:1071; passthrough: item_count, participant_count |
| `roundup_swept` | lib/roundupSweep.ts:79 | unknown | def lib/analytics.ts:1082; sends: amount_band; currency-blind band, no currency prop |
| `roundup_rule_saved` | app/auto-save.tsx:216 | unknown | def lib/analytics.ts:1084; passthrough: round_to, enabled |
| `payday_sweep_rule_saved` | app/auto-save.tsx:217 | unknown | def lib/analytics.ts:1086; passthrough: mode, enabled |
| `pot_locked` | app/auto-save.tsx:249 | unknown | def lib/analytics.ts:1088; passthrough: days |
| `pot_unlocked` | app/auto-save.tsx:284 | unknown | def lib/analytics.ts:1090; no props |
| `pot_early_withdraw` | app/(tabs)/spending.tsx:488, app/(tabs)/spending.tsx:630 | unknown | def lib/analytics.ts:1091; no props |
| `auto_save_opened` | app/auto-save.tsx:351 | view (name-inferred) | def lib/analytics.ts:1092; no props |
| `complaint_draft_requested` | app/complaints/new.tsx:131 | intent (name-inferred) | def lib/analytics.ts:1101; passthrough: issue_type |
| `complaint_drafted` | app/complaints/new.tsx:167 | unknown | def lib/analytics.ts:1103; passthrough: issue_type, is_free_draft |
| `complaint_copied` | app/complaints/new.tsx:522 | unknown | def lib/analytics.ts:1105; passthrough: issue_type |
| `complaint_emailed` | app/complaints/new.tsx:199 | unknown | def lib/analytics.ts:1107; passthrough: issue_type |
| `complaint_saved` | app/complaints/new.tsx:224 | unknown | def lib/analytics.ts:1109; passthrough: issue_type |
| `complaint_status_changed` | app/complaints/index.tsx:111 | unknown | def lib/analytics.ts:1111; passthrough: from, to |
| `complaint_paywall_hit` | app/complaints/new.tsx:175 | failure (name-inferred) | def lib/analytics.ts:1113; no props |
| `insight_action_tapped` | NO CALLER for Analytics.insightActionTapped (defined lib/analytics.ts:1120) | intent (name-inferred) | def lib/analytics.ts:1120; passthrough: type, source |
| `compare_viewed` | app/compare.tsx:43 | exposure (name-inferred) | def lib/analytics.ts:1126; no props |
| `compare_invite_tapped` | app/compare.tsx:64 | intent (name-inferred) | def lib/analytics.ts:1127; no props |
| `sub_audit_action_tapped` | components/SubscriptionAuditCard.tsx:77 | intent (name-inferred) | def lib/analytics.ts:1132; passthrough: suggestion |
| `bnpl_marked` | components/QuickSubscriptionModal.tsx:229, components/SubscriptionCarousel.tsx:531 | unknown | def lib/analytics.ts:1137; passthrough: provider |
| `debt_advice_shown` | components/DebtAdviceCard.tsx:34 | exposure (name-inferred) | def lib/analytics.ts:1143; passthrough: context |
| `debt_advice_opened` | app/(tabs)/profile.tsx:793, app/debts.tsx:101, app/credit-health.tsx:379 | view (name-inferred) | def lib/analytics.ts:1145; no props |
| `debt_added` | components/DebtBottomSheet.tsx:124 | unknown | def lib/analytics.ts:1151; passthrough: kind, hasRate, hasMinimum |
| `debt_payment_logged` | lib/debtPayments.ts:109 | unknown | def lib/analytics.ts:1153; passthrough: source, clearedIt |
| `debt_strategy_changed` | components/DebtsList.tsx:114 | unknown | def lib/analytics.ts:1155; passthrough: strategy |
| `faq_opened` | app/profile/faq.tsx:38 | view (name-inferred) | def lib/analytics.ts:1160; no props |
| `faq_question_opened` | app/profile/faq.tsx:49 | view (name-inferred) | def lib/analytics.ts:1161; passthrough: question |
| `credit_health_opened` | app/credit-health.tsx:117 | view (name-inferred) | def lib/analytics.ts:1166; no props |
| `credit_health_action_toggled` | app/credit-health.tsx:188 | unknown | def lib/analytics.ts:1167; passthrough: action_id |
| `credit_health_score_logged` | app/credit-health.tsx:208 | unknown | def lib/analytics.ts:1169; passthrough: scale |
| `credit_health_atlas_opened` | app/credit-health.tsx:215 | view (name-inferred) | def lib/analytics.ts:1171; no props |
| `credit_health_resource_tapped` | app/credit-health.tsx:397 | intent (name-inferred) | def lib/analytics.ts:1172; passthrough: name |
| `settle_sheet_opened` | components/SettleUpSheet.tsx:100 | view (name-inferred) | def lib/analytics.ts:1176; no props |
| `settle_rail_opened` | components/SettleUpSheet.tsx:157 | view (name-inferred) | def lib/analytics.ts:1177; passthrough: rail |
| `settle_submitted` | app/split-bill/[id].tsx:461, components/SettleUpSheet.tsx:176 | unknown | def lib/analytics.ts:1178; passthrough: has_proof |
| `settle_confirmed` | app/split-bill/proof/[participantId].tsx:118, app/split-bill/person/[participantId].tsx:183, app/split-bill/[id].tsx:667 | unknown | def lib/analytics.ts:1179; no props |
| `settle_rejected` | app/split-bill/proof/[participantId].tsx:146, app/split-bill/person/[participantId].tsx:211, app/split-bill/[id].tsx:643 | unknown | def lib/analytics.ts:1180; no props |
| `scan_subscription_prompt_shown` | components/ScanSubscriptionReconcile.tsx:184 | exposure (name-inferred) | def lib/analytics.ts:1183; passthrough: merchant_hash, cycle, source; merchant_hash = 32-bit djb2 of the normalised merchant name (lib/analytics.ts:1223-1229): reversible for common merchants by dictionary |
| `scan_subscription_added` | components/ScanSubscriptionReconcile.tsx:247 | unknown | def lib/analytics.ts:1185; passthrough: merchant_hash, cycle, source; merchant_hash = 32-bit djb2 of the normalised merchant name (lib/analytics.ts:1223-1229): reversible for common merchants by dictionary |
| `scan_subscription_date_fixed` | components/ScanSubscriptionReconcile.tsx:284 | unknown | def lib/analytics.ts:1187; passthrough: merchant_hash, cycle, source; merchant_hash = 32-bit djb2 of the normalised merchant name (lib/analytics.ts:1223-1229): reversible for common merchants by dictionary |
| `scan_subscription_declined` | components/ScanSubscriptionReconcile.tsx:205 | dismissal (name-inferred) | def lib/analytics.ts:1189; passthrough: merchant_hash, cycle, source; merchant_hash = 32-bit djb2 of the normalised merchant name (lib/analytics.ts:1223-1229): reversible for common merchants by dictionary |
| `goal_savings_added` | app/(tabs)/goals/[id].tsx:840, hooks/useGoals.tsx:521, hooks/useGoalWithdrawals.ts:351, hooks/useGoalWithdrawals.ts:462 | unknown | def lib/analytics.ts:1195; passthrough: is_shared, source, amount_bucket, priority |
| `goal_withdrawn` | hooks/useGoalWithdrawals.ts:557, hooks/useGoalWithdrawals.ts:643, hooks/useGoalWithdrawals.ts:727, hooks/useGoalWithdrawals.ts:815 | unknown | def lib/analytics.ts:1197; passthrough: is_shared |
| `goal_coach_shown` | app/(tabs)/goals/[id].tsx:1977 | exposure (name-inferred) | def lib/analytics.ts:1203; passthrough: state, has_plan, capacity, is_shared |
| `goal_plan_accepted` | components/goalCoach/GoalPlanSheet.tsx:253 | unknown | def lib/analytics.ts:1205; passthrough: cadence, fits, has_reason, has_checkpoint, is_shared |
| `goal_plan_revised` | components/goalCoach/GoalPlanSheet.tsx:246 | unknown | def lib/analytics.ts:1207; passthrough: cadence, fits, direction, trigger |
| `goal_plan_cleared` | components/goalCoach/GoalPlanSheet.tsx:285 | unknown | def lib/analytics.ts:1209; sends:  |
| `goal_plan_snoozed` | app/(tabs)/goals/[id].tsx:2013, components/goalCoach/GoalPlanSheet.tsx:299 | unknown | def lib/analytics.ts:1211; passthrough: state |
| `goal_coach_contribution_confirmed` | app/(tabs)/goals/[id].tsx:1820 | unknown | def lib/analytics.ts:1214; passthrough: state, matched_plan, occasion, amount_bucket |
| `goal_coach_fallback` | hooks/useGoalCoachNote.ts:57, hooks/useGoalCoachNote.ts:64, hooks/useGoalCoachNote.ts:69, hooks/useGoalCoachNote.ts:75 | unknown | def lib/analytics.ts:1217; passthrough: cause |
| `goal_coach_feedback` | NO CALLER for Analytics.goalCoachFeedback (defined lib/analytics.ts:1219) | unknown | def lib/analytics.ts:1219; sends: p),   merchantHash(merchant: string): string / undefined { const n = merchant.tr (type: helpful, state) |
| `checkin_advised` | app/assistant/[id].tsx:3258 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=checkins |
| `checkin_answered` | app/assistant/[id].tsx:3187 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=checkins |
| `checkin_card_opened` | components/AtlasCheckinCard.tsx:71 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=checkins |
| `checkin_dismissed` | app/assistant/[id].tsx:3156, components/AtlasCheckinCard.tsx:80 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=checkins |
| `checkin_error` | app/assistant/[id].tsx:3277 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=checkins |
| `checkin_gate_converted` | app/assistant/[id].tsx:5465 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=checkins |
| `checkin_gate_shown` | app/assistant/[id].tsx:3140 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=checkins |
| `checkin_opened` | app/assistant/[id].tsx:3446 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=checkins |
| `coach_style_prompt_dismissed` | app/(tabs)/index.tsx:1696 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=profile |
| `coach_style_prompt_shown` | app/(tabs)/index.tsx:1565 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=profile |
| `coach_style_set` | hooks/useCoachIntensity.ts:233 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=profile |
| `debt_resource_tapped` | components/DebtAdviceCard.tsx:60 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=debt_help |
| `halal_pref_changed` | lib/halalPreference.ts:64 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=atlas_chat |
| `halal_search_shown` | app/assistant/[id].tsx:2702, app/goal-chat/[id].tsx:740 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=atlas_chat |
| `home_slot_dismissed` | app/(tabs)/index.tsx:2615, app/(tabs)/index.tsx:2628 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=dashboard |
| `home_slot_shown` | app/(tabs)/index.tsx:2623 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=dashboard |
| `home_widget_nudge_dismissed` | components/HomeWidgetNudge.tsx:279 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=nudges |
| `home_widget_nudge_opened` | components/HomeWidgetNudge.tsx:271 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=nudges |
| `iou_created` | app/split-bill/iou.tsx:87 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=split_bill |
| `notif_permission_result` | app/(tabs)/index.tsx:1424, components/SplitNotifyRow.tsx:65 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=profile |
| `notif_preprompt_action` | app/(tabs)/index.tsx:1419, app/(tabs)/index.tsx:1443 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=profile |
| `notif_preprompt_shown` | app/(tabs)/index.tsx:1405 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=profile |
| `promo_expiry_banner_shown` | components/PromoBanner.tsx:229 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=pro_paywall |
| `promo_expiry_keep_pro_tapped` | components/PromoBanner.tsx:255 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=pro_paywall |
| `promo_offer_dismissed` | app/promo-offer.tsx:84 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=pro_paywall |
| `promo_offer_redeem_tapped` | lib/promoOffer.ts:145 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=pro_paywall |
| `promo_offer_returned` | lib/promoOffer.ts:119 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=pro_paywall |
| `promo_offer_shown` | app/promo-offer.tsx:56, components/PromoOfferRow.tsx:52 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=pro_paywall |
| `push_token_register_failed` | lib/notificationService.ts:170 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=profile |
| `review_prompt_requested` | lib/reviewPrompt.ts:308, lib/reviewPrompt.ts:349 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=nudges |
| `review_prompt_skipped` | lib/reviewPrompt.ts:102 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=nudges |
| `selfclaim_bill_created` | app/split-bill/scan.tsx:672 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=split_bill |
| `selfclaim_finalized` | app/split-bill/[id].tsx:746 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=split_bill |
| `selfclaim_item_claimed` | app/join-split/[code].tsx:633 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=split_bill |
| `selfclaim_self_added` | app/join-split/[code].tsx:457 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=split_bill |
| `share_profile_card_shared` | components/share/ShareProfileSheet.tsx:143, components/share/ShareProfileSheet.tsx:150 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=friends_challenges |
| `solon_swearing_set` | hooks/useSolonSwearing.ts:120 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=profile |
| `splitbill_assignments_edited` | app/split-bill/assign/[id].tsx:355 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=split_bill |
| `statement_backfill_accepted` | components/BankImportScreen.tsx:1429 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=scanner |
| `statement_scan_completed` | components/BankImportScreen.tsx:740 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=scanner |
| `statement_scan_failed` | components/BankImportScreen.tsx:1002, components/BankImportScreen.tsx:1075 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=scanner |
| `statement_scan_started` | components/BankImportScreen.tsx:909 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=scanner |
| `statement_screenshots_added` | components/BankImportScreen.tsx:467 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=scanner |
| `summer_photocard_shared` | app/summer/result.tsx:371 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=summer_challenge |
| `voice_expense_logged` | lib/voiceExpenseEffects.ts:19 | unknown | direct track() outside the Analytics object (props not reviewed in core phase); registry feature=transactions |
| `$screen` | lib/analytics.ts:150 (posthog.screen) <- app/_layout.tsx:1174 (pathname change) and app/_layout.tsx:1202 (background->active resume, resumed:true) | view | $screen_name = normalizeScreenPath(pathname) (lib/screenTimer.ts:49-72); props previous_screen (normalised), param_keys (sorted KEYS only), resumed, feature, feature_area; SDK screen() is async (awaits _initPromise, posthog-rn.js) then registerForSession({$screen_name}) so every later event carries $screen_name; mount-time events of the new screen run before the root effect and carry the PREVIOUS $screen_name (inferred from React child-first effect order); redirect/splash screens count (no minimum dwell) |
| `$autocapture` | node_modules/posthog-react-native/dist/PostHogProvider.js (View onTouchEndCapture) -> dist/autocapture.js autocaptureFromTouchEvent; config lib/posthogAutocapture.ts:5-15 used at app/_layout.tsx:1390-1393 | intent (every touch end, including scroll/drag releases) | $event_type touch, $elements (<=20 ancestors: tag_name = ph-label or component displayName/name, attr__testID, attr__ph-label), $touch_x, $touch_y + super/session props; no feature stamp; testIDs embedding row ids/user ids/dates ship (e.g. app/family/index.tsx:808 family-add-friend-${f.user_id}, components/ActivityModal.tsx:99); ~211 distinct static ph-labels at 236 sites vs ~1506 Pressable/Touchable JSX sites; 0 ph-no-capture; duplicates explicit *_tapped events |
| `$identify` | context/AuthContext.tsx:271 (warmAuthenticatedServices, non-anonymous users), lib/analytics.ts:69 (identifyUser <- setIncomeModeProperty <- hooks/useIncomeMode.ts:152,250) | server_success (real session applied) | distinct_id = Supabase user id; $anon_distinct_id merges device anon id; anonymous Supabase sessions are skipped (context/AuthContext.tsx:268, lib/analytics.ts:88); first_seen_at $set_once = account created_at in AuthContext but new Date() in identifyUser (two meanings) |
| `$set` | lib/analytics.ts:106 setPersonProps <- lib/analyticsTraits.ts:96, lib/installAttributionCapture.ts:129, lib/notificationPermission.ts:179; identify() for an already-identified id -> setPersonProperties (posthog-core.js:189) | background (state sync) | identifyUser stamps $set_once first_seen_at=new Date() each call so the SDK duplicate hash (posthog-core.js:740-741) never matches -> a $set per income-mode read (each launch/token refresh); install attribution sets person props on first launch for anonymous devices, enabling person processing (identified_only effectively becomes always) |
| `Application Installed` | node_modules/posthog-react-native/dist/posthog-rn.js captureAppLifecycleEvents (default on; lib/posthog.ts:20-33 does not disable) | background (first launch with no persisted installed_app_build) | also re-fires after reinstall or loss of .posthog-rn.json; registry feature platform |
| `Application Updated` | node_modules/posthog-react-native/dist/posthog-rn.js captureAppLifecycleEvents | background (native build number changed) | props previous_version, previous_build; OTA updates never trigger it ($app_build/$app_version are native) |
| `Application Opened` | node_modules/posthog-react-native/dist/posthog-rn.js captureAppLifecycleEvents (once per cold start after storage init) | view (cold start) | url = Linking.getInitialURL(); stripped with $deeplink/referring_application by before_send scrubLifecycleUrls (lib/posthogAutocapture.ts:22-37) |
| `Application Became Active` | node_modules/posthog-react-native/dist/posthog-rn.js AppState listener | view (foreground) | overlaps the resumed $screen fired at app/_layout.tsx:1202 |
| `Application Backgrounded` | node_modules/posthog-react-native/dist/posthog-rn.js AppState listener | background | SDK also calls flush() on every AppState change |
