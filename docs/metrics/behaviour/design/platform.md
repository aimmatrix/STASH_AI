# Tracking platform layer: design (behaviour-intel, analytics schema v2)

Design only. Nothing in the repository was modified. Code facts were read from
`the behaviour-intel worktree` (origin/main f1dcad5b, clean before and after).
SDK facts come from `node_modules` (posthog-react-native 4.41.1, @posthog/core 1.25.2, expo-updates 29.0.20,
expo-crypto 15.0.9, NetInfo 11.4.1, expo-constants 18.0.13, expo-file-system 19.0.23,
@supabase/auth-js 2.93.2, RevenueCat purchases-typescript-internal).

Labels:
- **[V]** verified in code or the SDK at the cited place.
- **[I]** inferred. Each one needs a device or live check before anyone relies on it.
- **OWNER** an action only the owner can take: deploy, a SQL row, a live PostHog setting, a legal call.

---

## 0. Decisions at a glance

| # | Topic | Decision |
|---|---|---|
| D1 | Static context (OS, OTA, environment, schema) | Fill it through the SDK's own `customAppProperties` hook at client construction, not `register()`. It then lands on every event, including lifecycle, `$screen` and `$autocapture`. It survives `reset()`, never goes stale across launches, and needs no re-register. |
| D2 | OS fields | Fill the SDK's own `$os_name`, `$os_version` and `$is_emulator` from `Platform` (plus a path check for the iOS simulator). Do not add a duplicate `platform` key. |
| D3 | Build environment name | `app_environment` (development, preview, production, unknown). It must **not** be called `environment`: common app properties override event properties of the same name, and client purchase events need `environment` to match the server's `sandbox`/`production`. |
| D4 | Local time | Add `local_hour`, `local_dow` and `utc_offset_min` in a `before_send` step, computed from the SDK's own `timestamp` for that event. Applies to every non-`$` event (custom events plus `Application *`). Not on `$screen` or `$autocapture`. |
| D5 | Allowlist vs sanitiser | Hybrid. New canonical events use a strict typed allowlist with runtime validation. About 300 legacy names become a frozen list behind a generic sanitiser in `track()`, plus a forbidden-key guard test. New event names cannot bypass the catalogue. |
| D6 | Autocapture `testID` | Drop `testID` from `propsToCapture`; do not scrub it in `before_send`. No dashboard or query reads `attr__testID`; they read only `attr__ph-label` and a tag-name fallback. |
| D7 | Raw error text | Replace it with a closed `error_code` vocabulary (plus an optional `error_status`). The text itself never leaves the device. |
| D8 | No-op client crash (CORE-08) | **Confirmed.** Fix it by giving the no-op client explicit members, a Proxy fallback, and a provider-level test. |
| D9 | Queue and batches | Keep the SDK numbers. Measure loss through `posthog.on('error')` and a queue-length check. Shed `$autocapture` under backpressure so custom events are not the "oldest" dropped. |
| D10 | Feedback prompt control | A `public.app_config` row `feedback_prompt_v1` (table and RLS exist, no migration). A missing or unreadable row means off. Hard safety floors live in code. Rollout: internal, then 10%, with a 20% holdout. |
| D11 | Opt-out | Recommend a Profile → Privacy switch (OWNER decision). Its state is stored durably, outside AsyncStorage, re-applied after every `reset()`, and opting out also purges the queue. |
| D12 | Person deletion | An owner-run weekly script: dry-run by default, cross-checked against `auth.users`, run at least 7 days after deletion. It is not inline in `delete-user`, because events still queued on the device would re-create the person. |
| D13 | Activation re-fires | No new guard store. First activation per person is defined by the `$set_once activated_at` person property or by first value event, never by counting `activated` events. Product gates that read the same key are unchanged; they go to the backlog. |

---

## 1. Questions, evidence kinds and how the catalogue uses them

Every canonical event and every new property must name at least one question and a decision it could change.
The test in §3.7 enforces this.

| Q | Question (founder's goal) | Typical decision |
|---|---|---|
| Q1 | What are users trying to accomplish? (self-reported and entry-point intent) | Which job to make first-class; copy and placement |
| Q2 | What do they do, in what order, from which entry points? | Which entry points to keep, promote or delete |
| Q3 | When (user-local time) and how often? | Reminder and push timing; habit design |
| Q4 | Where do they succeed, struggle, recover or leave? | What to fix next (bug, UX, offline, server) |
| Q5 | Which features give repeat value, and to whom? | What to invest in or cut (`unprovenNav`, `offThesisFeatures`) |
| Q6 | What should be fixed next? (ranked friction × reach) | Backlog order |
| Q7 | Did an improvement help? (before and after by bundle) | Keep, iterate or roll back an OTA |
| Q0 | Can the data be trusted? (completeness, environment, identity) | Dashboard filters; SDK config; release checks |

Every catalogue entry declares `evidence`:
- `observed`: an action or an outcome.
- `exposure`: something was shown.
- `self_reported`: the feedback prompt.
- `system`: lifecycle, identity, delivery health.

Hypotheses are never encoded as events. "Frustrated", "rage tap" and "confused" are analysis-time labels computed from observed events.

---

## 2. Common context

### 2.1 Static per-process context, through `customAppProperties` (D1)

**Why this hook.**
- [V] The RN client computes `this._appProperties` in its constructor, from `options.customAppProperties(getAppProperties())`. It then spreads them into `getCommonEventProperties()` for every message: `capture`, `autocapture`, `screen`, lifecycle and `$identify`/`$set` (`posthog-react-native/dist/posthog-rn.js` constructor and `getCommonEventProperties`).
- [V] These values are not persisted super properties, so `reset()` cannot clear them.
- [V] `_setDefaultPersonPropertiesForFlags` already reads `$os_name` and `$os_version` from them.
- `register()` behaves worse here. Its values are persisted, so after an OTA the previous bundle's values would ride on the first events of the next launch, until re-registered. `reset()` also wipes them.

**Collision rule [V].** `enrichProperties` returns `{...superProps, ...sessionProps, ...eventProps, ...getCommonEventProperties(), $session_id}` (`@posthog/core/dist/posthog-core.js` `enrichProperties`). App properties therefore **override** event properties that share a name.
- Every name below is reserved.
- The catalogue test fails if any event uses one as an event property.
- The scan of current keys found `channel` already used as an event key, which is why the OTA keys carry an `ota_` prefix.

| Property | Source (JS only, OTA-safe) | Values | Q, decision |
|---|---|---|---|
| `$os_name` | `Platform.OS` | `iOS`, `Android` (the same strings expo-device would send) | Q2/Q5/Q0. Platform-specific priorities (for example, Android has no push: 0 Android tokens, live.md G). |
| `$os_version` | iOS: `String(Platform.Version)`. Android: `Platform.constants.Release` (falls back to `String(Platform.Version)`). | e.g. `17.4`, `14` | Q0/Q4. OS-specific breakage. |
| `$is_emulator` | iOS: `require('expo-file-system/legacy').documentDirectory` contains `/CoreSimulator/`. Android: `Platform.constants.Fingerprint` starts with `generic` or contains `emulator`, or `Model` matches `/sdk_gphone\|Emulator\|Android SDK built for/`. Only the boolean is sent; omitted when detection fails. | `true`/`false` | Q0. Drop simulator traffic. Sentry found 66 of 74 "production" events were simulator traffic (`lib/sentry.ts:70-75`). [I] Needs a check on one real device and one simulator. |
| `ota_update_id` | `Updates.updateId` (expo-updates 29) [V] | uuid or null | Q7/Q0. Before and after per published bundle; OTA reach. `$app_version` is the binary (live.md C). |
| `ota_channel` | `Updates.channel` [V] | `production`, `preview`, `development`, null | Q0 |
| `ota_runtime_version` | `Updates.runtimeVersion` [V] | e.g. `2.3.3` | Q0/Q7. Which runtime an update targeted. |
| `ota_embedded` | `Updates.isEmbeddedLaunch` [V] | boolean | Q7. Share of users still on the store bundle. |
| `ota_emergency` | `Updates.isEmergencyLaunch` [V] | boolean | Q0/Q7. A downloaded update failed to launch, the same class as the 17–18 Sep crash. Triggers a rollback check. |
| `app_environment` | `__DEV__` → `development`; else from `Updates.channel` (`production` / `preview` / `development`); else `unknown` | enum | Q0. Dashboards filter `= 'production'` (CORE-02, critic §3.9). |
| `analytics_schema` | Constant `ANALYTICS_SCHEMA` from the catalogue | integer, `2` for this design. Missing on older bundles, which count as 1. | Q0/Q7. Cutovers: a query can say "from schema ≥ 2". |

Implementation notes:
- One pure function, `buildAppProperties(base)`, in a new `lib/analyticsContext.ts`. It requires `expo-updates` and `expo-file-system/legacy` lazily inside `try`, as `lib/analyticsTraits.ts:73-83` already does for expo-localization.
- On any throw it returns `base` unchanged.
- It is passed as `customAppProperties: buildAppProperties` in `lib/posthog.ts:20-33`.
- The constructor runs at module load, so a throw would reach the existing try/catch and fall back to the no-op client. Section 6.1 makes that fallback safe.

**Not added (lean).**
- Device model: no named question needs it. iOS cannot supply it without expo-device, and it is fingerprinting.
- In-app language (critic §3.12): optional for v2; it is a dynamic super property.
- Pro status: billing truth is server-side.
- Git commit of the bundle: it would need a new env var in the OTA pipeline, which is the 17–18 Sep crash class. Map `ota_update_id` to a commit through the release log instead.

### 2.2 Dynamic super properties and `reset()`

- Only `market_device` stays a `register()` super property. Today it is registered at module load (`app/_layout.tsx:1129`) and after reset (`context/AuthContext.tsx:473`).
- New: one function, `afterAnalyticsReset()`, in `lib/analyticsContext.ts`. It runs `registerDeviceMarket()` and `reapplyOptOut()` (§8), and is called everywhere `reset()` is called. Today that is the `SIGNED_OUT` handler; §5.3 adds the account-switch path.
- Nothing in §2.1 needs re-registering.

### 2.3 Per-event occurrence context (D4)

The `before_send` step is `withOccurrenceContext(event)`:

```ts
if (!event || typeof event.event !== 'string' || event.event.startsWith('$')) return event; // skips $screen, $autocapture, $identify, $set, $exception, ...
const d = event.timestamp instanceof Date && !isNaN(+event.timestamp) ? event.timestamp : new Date();
const dow = d.getDay();                                  // 0 = Sunday
return { ...event, properties: { ...event.properties,
  local_hour: d.getHours(),                              // 0..23 on the device clock
  local_dow: dow === 0 ? 7 : dow,                        // ISO 1 = Mon .. 7 = Sun, same as HogQL toDayOfWeek
  utc_offset_min: -d.getTimezoneOffset() } };            // e.g. BST +60, GMT 0, WAT +60
```

Why `before_send` and not `track()`:
1. **The same instant as the SDK timestamp.** [V] `prepareMessage` stamps `timestamp` at enqueue (`posthog-core-stateless.js:526-545`). `processBeforeEnqueue` hands that `timestamp` to `before_send` as a `Date` (`posthog-core.js:753-799`). Local hour and timestamp therefore describe one instant, even when the call is deferred until storage loads (`wrap()`). Offline events keep their real local time.
2. **Coverage.** It also covers the two raw captures that bypass `track()` (`activated` and `sign_up`, `lib/analytics.ts:1253,1287`). It covers `Application Opened` and `Application Became Active` too, which answer "when do people come back" (Q3).
3. **Zero churn in existing tests.** Every suite that inspects payloads mocks `lib/posthog` (8 suites), and three of them assert exact shapes: `analyticsPrivacy`, `transactionLoggedSurface`, and `analyticsFeatures` "track() stamps". Adding keys in `track()` would break about 20 assertions for no gain.

Details:
- **DST.** The offset is per event, so the 25 Oct 2026 UK clock change is handled. The test must set `process.env.TZ = 'Europe/London'` inside the file and assert that offsets differ either side of 01:00 UTC on 25 Oct. This follows the memory note on DST and the UTC jest default.
- **Device clock skew.** `local_hour` follows the device clock, which is what the user saw. PostHog corrects `timestamp` with `sent_at`, so the two can disagree by the skew, normally minutes [I].
- **Why both `local_hour` and `utc_offset_min`.** `toTimeZone(timestamp, properties.$timezone)` needs a constant zone in ClickHouse, so per-row local time is impractical from `$timezone` [I]. `utc_offset_min` makes HogQL exact (`timestamp + toIntervalMinute(utc_offset_min)`). `local_hour` and `local_dow` make one-click insight breakdowns possible.
- These three names are reserved: no event may send them.
- **Expense dates are date-only.** The platform provides `logDelayBucket(expenseDayKey, now)` in `lib/analyticsPolicy.ts`, using `utils/calendarDays.calendarDaysBetweenKeys`. It returns `same_day`, `1d`, `2_7d`, `8_30d`, `31d_plus`, `future` or `unknown`. The exact date never leaves the device. The expense designer owns the call sites.

### 2.4 Network state, only where it is justified

- The `net` property takes `online`, `offline` or `unknown`.
- Only catalogue events that declare `context: ['net']` carry it: expense save outcomes, scan outcomes, offline-sync results, purchase results and AI-request outcomes (Q4: offline vs server failure).
- The source is an in-memory cache, `noteNetworkState(isOnline)`, called by the existing `NetworkProvider` (`context/NetworkContext.tsx`, `deriveOnline` with its cold-start grace) with one additive line. There is no second NetInfo listener and no `NetInfo.fetch()` at capture time.

### 2.5 Shared property dictionary (all designers use these names)

Defined once in `lib/analyticsCatalogue.ts` as `PROPERTY_DICTIONARY`; canonical events reference its entries.

| Name | Type | Meaning |
|---|---|---|
| `journey_id` | client uuid from `expo-crypto.randomUUID()` | One attempt at one job: open, steps, outcome, feedback. Never a DB id. Never persisted past the journey. |
| `prompt_id` | client uuid | One feedback-prompt showing |
| `surface` | enum per event | Where in the UI the action happened. Canonical events never rely on `$screen_name`, which is shifted for mount-time events (CORE-12). |
| `entry` | the existing `LogSheetEntry` vocabulary (`lib/analytics.ts:187-201`) | What opened the journey (Q2) |
| `outcome` | enum per event (`success`, `queued_offline`, `failed`, `abandoned`, `cancelled`, …) | Result of a journey step (Q4) |
| `error_code` | closed enum (§4.3) | Why it failed. Never text. |
| `error_status` | int 100–599 | HTTP status, when there was one |
| `amount_band` | `amountBand()` vocabulary `0`, `<10`, `10-50`, `50-100`, `100-500`, `500+` | Money, coarse |
| `currency_iso` | `/^[A-Z]{3}$/`, from `currencyIso(codeOrSymbol)` | **Required next to any `*_band` money property on canonical events.** Bands are currency-blind (CORE-11) and `transaction_logged.currency` mixes `£` with `NGN` (EXP-12). |
| `count_band` | `0`, `1`, `2-5`, `6-20`, `21+` | Counts |
| `duration_band` | `<2s`, `2-5s`, `5-15s`, `15-60s`, `1-5m`, `5m+` | Time to complete (Q4) |
| `log_delay` | §2.3 | Day-level delay between the expense date and when it was logged |
| `net` | §2.4 | Network at the time of the outcome |
| `source` | `client`, `revenuecat_webhook`, `atlas_checkin` | Which system produced the event |

---

## 3. Versioned event catalogue

### 3.1 Files

| File | Contents | Imports |
|---|---|---|
| `lib/analyticsPolicy.ts` | Forbidden keys, sanitiser, redaction, `errorCode()`, `purchaseErrorCode()`, bands, `currencyIso()`, `logDelayBucket()` | Pure. No native or PostHog imports, so it is jest-safe (the same rule as `lib/activationFlag.ts`). |
| `lib/analyticsCatalogue.ts` | `ANALYTICS_SCHEMA`, `QUESTIONS`, `PROPERTY_DICTIONARY`, `CANONICAL_EVENTS` (`as const`), `LEGACY_EVENTS` (frozen), `LEGACY_EXEMPTIONS`, `CHANGELOG`, `validateCanonical()`, typed `emit()` | `analyticsPolicy` only |
| `lib/analyticsContext.ts` | `buildAppProperties`, the `before_send` pipeline, `afterAnalyticsReset`, network cache, delivery-health counters, ask-slot registry (§7.3) | Lazy native requires. Never imports `lib/analytics` or `lib/posthog`, which avoids an import cycle. The client is bound later with `bindClient(client)`. |
| `docs/analytics/catalogue.json` | A generated, machine-readable snapshot so `scripts/posthog/*.mjs` and dashboards can read event kinds, statuses and cutovers without TS | A test asserts it is fresh, the same pattern as `lib/analyticsFeatures.json`. |

`lib/analyticsFeatures.json` stays the only source for the `feature`/`feature_area` stamp. Canonical events must also be mapped there; the existing test enforces this once its source scanner learns `emit('…'` (§3.7).

### 3.2 Entry shape

```ts
type PropSpec =
  | { t: 'enum'; values: readonly string[]; optional?: true }
  | { t: 'bool'; optional?: true }
  | { t: 'int'; min: number; max: number; optional?: true }
  | { t: 'local_id'; optional?: true }                        // uuid from expo-crypto, never a DB id
  | { t: 'code'; re: RegExp; maxLen: number; optional?: true }; // e.g. product_id /^[a-z0-9_.]{1,64}$/, currency_iso

interface CanonicalSpec {
  status: 'canonical';
  since: number;                     // schema version that introduced it
  evidence: 'observed' | 'exposure' | 'self_reported' | 'system';
  questions: readonly QId[];         // at least one
  decision: string;                  // the decision it can change
  fires_on: 'intent' | 'local_success' | 'server_success' | 'failure' | 'dismissal' | 'exposure' | 'system';
  props: Record<string, PropSpec>;
  context?: readonly ('net')[];
  supersedes?: string;               // legacy name it replaces, with a cutover
}

type LegacyStatus =
  | { status: 'legacy' }                                                        // keeps firing, meaning unchanged
  | { status: 'legacy_changed'; changes: readonly ChangeRef[] }                 // privacy or additive edits, see CHANGELOG
  | { status: 'superseded'; superseded_by: string; cutover_schema: number }     // keeps firing during overlap
  | { status: 'dead'; why: string };                                            // the 10 no-caller builders (core §7)
```

Server-emitted names are listed for completeness with `source`, for example `subscription_started` (webhook) and `checkin_pushed`.

### 3.3 Canonical events: strict allowlist

`emit<E extends CanonicalName>(event: E, props: PropsOf<E>)`:
- `PropsOf` is inferred from the `as const` spec, so TypeScript rejects unknown keys and wrong enum literals at compile time.
- At runtime, `validateCanonical(name, props)`:
  1. drops keys not in the spec;
  2. drops values that fail their spec: enum not in list, non-integer or out-of-range int, string failing its regex or longer than `maxLen`, non-uuid `local_id`;
  3. records missing required keys.
- Every dropped, missing or redacted field counts toward one diagnostic property, `policy_edits` (int, present only when > 0). Drift is then visible in PostHog without leaking values.
- **Strict mode.** When `process.env.JEST_WORKER_ID` is set, or `__DEV__` is true, any policy edit on a canonical event throws inside a dev-only branch. Tests therefore fail loudly, and production silently drops and counts.
- Canonical events then pass through the same sanitiser (§3.4). For them it is a no-op backstop.
- `context: ['net']` events get `net` added after validation.

### 3.4 Legacy events: frozen list plus generic sanitiser (D5)

**Trade-off, decided explicitly.**

| Option | For | Against |
|---|---|---|
| Full allowlist for all ~300 names now | Strongest guarantee | Needs ~300 schemas written from code reading. Any omission silently drops a property a dashboard uses, which breaks the "never silently redefine" rule. Big-bang risk and large test churn. |
| Sanitiser only | No churn | Cannot catch semantic leaks: a merchant sent under `label`, an exact amount under `value`. |
| **Hybrid (chosen)** | New events are strict from day one. Legacy events get structural and content safety with zero changes to their meaning. The legacy set can only shrink. | Legacy semantic leaks are caught by the guard test (§3.7) and the explicit fixes (§4), not by runtime typing. |

`track(event, props)` order:
1. If the name is canonical → `validateCanonical`.
2. Else, if the name is not in `LEGACY_EVENTS` → still sent, sanitised, with `policy_edits` +1. This is a production fallback only; the test makes it impossible to merge.
3. Run `sanitizeProps(event, props)`.
4. Stamp `featureProps(event)` last, as today.

`sanitizeProps` rules (pure, never throws; on an internal error it returns `{}` plus `policy_edits`, so it fails closed):

| Rule | Detail |
|---|---|
| Reserved keys | Caller keys starting with `$` are dropped (only internal helpers may send `$set`/`$set_once`). The app-property names in §2.1 and the context names in §2.3 are dropped. |
| Forbidden key names (exact) | `merchant`, `merchant_name`, `merchant_key`, `payee`, `counterparty`, `description`, `note`, `notes`, `memo`, `detail`, `details`, `comment`, `query`, `search`, `search_query`, `item`, `item_query`, `item_label`, `prompt`, `message`, `text`, `content`, `transcript`, `ocr_text`, `raw_text`, `email`, `phone`, `address`, `postcode`, `name`, `first_name`, `last_name`, `full_name`, `display_name`, `username`, `nickname`, `title`, `invite_code`, `referral_code`, `join_code`, `offer_code`, `token`, `password`, `iban`, `account_number`, `sort_code`, `card_number`, `cvv`, `amount`, `price`, `balance`, `unclaimed`, `unclaimed_total`, `est_monthly_saving`, `reserved_per_day`, `required_per_day`, `target_amount`, `salary`, `hourly_rate` |
| Forbidden key patterns | Key matches `/(email\|phone\|iban\|password\|token\|card_number\|sort_code\|account_number)/` and the value is not boolean. Key matches `/(^\|_)(amount\|price\|balance\|saving\|savings\|salary\|income)(_\|$)/`, does not end in `_band`, `_bucket`, `_pct` or `_count`, **and the value is a number**. This keeps `filled_amount: true`, `has_price`, `amount_band` and `est_saving_band`. |
| Exemptions | `LEGACY_EXEMPTIONS` lists reviewed `(event, key)` pairs with a `why` and an optional allowed-values list. v2 has two: `credit_health_resource_tapped.name` and `debt_resource_tapped.name`, which carry static resource names. |
| Structure | Nested objects are dropped. Arrays are kept only if they hold primitives and have ≤ 20 items, each sanitised. Non-finite numbers are dropped. |
| String content | Emails, URLs (`https?://`, `www.`, `://`), runs of ≥ 8 digits (allowing single space or dash separators: cards, accounts, phones, full dates), and JWT-like `eyJ…` tokens are replaced with `'[redacted]'` for the **whole value**. Then the string is truncated to **120 chars** (legacy only; truncating keeps grouping stable for normal values). |
| UUIDs in legacy values | **Not redacted.** `checkin_id` and `request_id` are deliberate pseudonymous join keys for per-check-in funnels, and the user's own uuid is already the distinct_id. Canonical specs forbid DB ids by type (`local_id` only). |

Zero test churn: every value asserted by existing suites (`'Food'`, `'10-50'`, `'£'`, `'NGN'`, `'pro_monthly'`, `'upgrade'`, `{foo:'bar'}`) passes unchanged. `policy_edits` is absent when nothing was edited.

**Defence in depth in `before_send`.** `policyBackstop` runs on non-`$` events only:
- It drops forbidden keys and nested objects. This covers the raw `activated`/`sign_up` captures and any future direct capture; the existing `analyticsFeatures.test.ts:147` also forbids direct capture outside the wrapper.
- If it throws internally it returns `null` (the event is dropped) and increments `policyFailures` (§6.2), so it fails closed.
- `$`-events pass untouched, except `setPersonProps`, which gets the same sanitiser in `lib/analytics.ts:101-110`.

### 3.5 Versioning and cutover rules

- `ANALYTICS_SCHEMA` is an integer that goes up by one for every catalogue release that changes anything: an added event or property, a removed property, a semantics fix or a supersession. Every event carries it (§2.1). Events without it come from bundles older than v2.
- `CHANGELOG` entries look like `{ schema, kind: 'added' | 'added_prop' | 'removed_prop' | 'superseded' | 'semantics_fix' | 'code_path_fix', event, detail }`.
- **Never silently redefine.**
  - If an event's meaning would change, it becomes `superseded` and a new canonical name is introduced.
  - Both fire during an overlap of at least one schema version.
  - Dashboards move to the new name with `analytics_schema >= cutover_schema`.
  - Removing a property is allowed only as a privacy fix, and is recorded as `removed_prop`.
- **Code-path fixes are recorded as such.** For example, Profile sign-out starting to fire `sign_out`, or onboarding email sign-up starting to fire `sign_up`. Counts rise because missing data appears, not because the meaning changed. Dashboards annotate the OTA date.

**CHANGELOG for schema 2 (this design):**

| kind | event | detail |
|---|---|---|
| removed_prop + added_prop | `goal_reserve_notice` | `reserved_per_day` and `required_per_day` → `*_band` + `currency_iso`; `days_left` → `days_left_band` |
| removed_prop | `goal_invite_shared` | `invite_code` removed |
| removed_prop + added_prop | `product_discovery_view` | `query` → `query_source` |
| removed_prop + added_prop | `account_deletion_survey`, `subscription_cancelled_survey` | `detail` → `has_detail` |
| removed_prop + added_prop | `bnpl_marked` | `provider` → `has_provider` |
| removed_prop | `checkin_opened` | `merchant` removed |
| removed_prop + added_prop | `checkin_advised` | `est_monthly_saving` → `est_monthly_saving_band` + `currency_iso` |
| removed_prop + added_prop | `checkin_error`, `push_token_register_failed` | `reason` (raw text) → `error_code` |
| semantics_fix | `referral_redeem_failed` | The RPC-error branch sends `reason: 'rpc_error'` + `error_code`; the status branch is unchanged |
| semantics_fix | `onboarding_offer` | `reason` for a failure → `error_code` from the store error |
| removed_prop + added_prop | `selfclaim_finalized` | `unclaimed` and `unclaimed_total` → `*_band` + `currency_iso` |
| semantics_fix | `paywall_viewed.route` | Normalised with `normalizeScreenPath` |
| removed_prop | `$autocapture` | `attr__testID` no longer captured |
| added_prop | `sign_out` | `surface`, `clears_local_data`, `unsynced_expenses_band`, `parked_expenses_band` |
| code_path_fix | `sign_out` | Now also fired by Profile sign-out |
| code_path_fix | `sign_up` | Now fired by the onboarding email path |
| added_prop | `subscription_started`, `free_trial_started` (client) | `source`, `is_trial`, `period_type`, `store`, `environment` |
| added | platform events | `identity_reset`, `account_deletion_result`, `analytics_delivery_issue`, `feedback_prompt_{shown,answered,dismissed,excluded}` |
| removed_prop (recommended, low) | `scan_subscription_*` | `merchant_hash` (reversible djb2, EC-15) — OWNER decision |

### 3.6 Canonical events owned by the platform

| Event | evidence / fires_on | Props | Q, decision |
|---|---|---|---|
| `identity_reset` | system / system, captured **immediately before** every `posthog.reset()` | `cause`: `user_sign_out` / `account_deleted` / `account_switch` / `server_or_expired` | Q4: forced sign-outs are friction (fix session refresh if `server_or_expired` is material). Q0: person boundaries. |
| `account_deletion_result` | observed / server_success or failure, after `delete-user` returns and **before** local cleanup | `outcome`: `deleted` / `failed` / `unconfirmed_timeout`; `error_code?`; `error_status?` | Q4/Q5: churn by deletion, which the DB cannot count (critic §3.3). Also the input to the person-deletion script (§5.4). |
| `analytics_delivery_issue` | system / at most once per process, at the first background after a problem | `http_drops_band`, `overflow_band`, `shed_band`, `network_errors_band`, `policy_failures_band`, `queue_band` (all `count_band`) | Q0. Decision: tune SDK config (§6.2) or investigate ingestion. |
| `feedback_prompt_shown`, `_answered`, `_dismissed`, `_excluded` | exposure / self_reported / dismissal / system | §7.6 | Q1/Q4. Decision: which jobs to make first-class; whether asking itself hurts logging. |

### 3.7 Guard tests

1. **`__tests__/analyticsCatalogue.test.ts` (integrity).**
   - Names are unique.
   - Every canonical event has at least one `questions` entry, a `decision` and a valid `PropSpec`, and maps in `analyticsFeatures.json`.
   - No canonical property uses a reserved name (§2.1, §2.3).
   - Every money `*_band` property is accompanied by `currency_iso`.
   - Every name in source is either in `LEGACY_EVENTS` or canonical. The legacy list is frozen: a new literal name fails with "add it to CANONICAL_EVENTS".
   - `docs/analytics/catalogue.json` is fresh.
2. **`__tests__/analyticsForbiddenKeys.test.ts` (the guard the lead asked for).**
   - **Static.** Reuse and extend `eventNamesInSource()` from `__tests__/analyticsFeatures.test.ts`. Parse every `track('…', {…})`, `emit('…', {…})` and `Analytics.*` output literal, plus the type literal of pass-through builders, the same approach as the key scan in this phase. Fail when any emitted key matches the forbidden list or patterns without an exemption. The message names the file and line, for example `checkin_opened sends 'merchant' at app/assistant/[id].tsx:3446`.
   - **Runtime poison.** With `lib/posthog` mocked, call every `Analytics.*` builder, `markActivatedOnce`, `markSignUpOnce` and every canonical `emit` with a Proxy argument.
     - `ownKeys` returns every forbidden key plus the builder's own keys.
     - `get` returns `1234.56` for numeric-looking keys, and otherwise `'POISON Tesco alice@example.com 4111 1111 1111 1111 https://x.y/z eyJabc.def'`.
     - Assert, on what reaches `posthog.capture`:
       - no forbidden keys;
       - no nested objects;
       - no value containing `@`, `://` or ≥ 8 digits;
       - no `1234.56` anywhere (this catches a builder that renames an exact amount);
       - no string > 120 chars;
       - `$set_once` appears only on `activated` and `sign_up`.
     - Builders that throw on poison input go in a `SKIP_RUNTIME` map with a reason, and the map must stay ≤ 10 entries.
3. **`__tests__/analyticsPolicy.test.ts`.** Sanitiser rules one by one, `errorCode` and `purchaseErrorCode` tables, bands, `currencyIso('£') === 'GBP'`, `logDelayBucket` across DST.
4. **`__tests__/analyticsContext.test.ts`.**
   - `buildAppProperties`, with expo-updates mocked for embedded, OTA and `__DEV__` cases; the `throw` path returns `base`.
   - `withOccurrenceContext` with `TZ` set in the file: BST vs GMT offsets differ, ISO dow, and `$screen`/`$autocapture` untouched.
   - Backpressure shedding; `policyBackstop` fail-closed.
5. **`__tests__/analyticsPrivacy.test.ts`** gains exact-shape cases for every builder fixed in §4.
6. **`__tests__/posthogAutocapture.test.ts`** asserts `propsToCapture` equals `['ph-label']` and that a `testID` on the touched element never reaches `$elements`, using the real SDK `autocaptureFromTouchEvent`.

---

## 4. Privacy fixes, with call sites

### 4.1 Client fixes (OTA-safe, all inside the analytics layer or the call's props)

| # | Finding | Today [V] | Change |
|---|---|---|---|
| P1 | `goal_reserve_notice` sends exact money (CORE-03, ID-05, LIVE-07: 11 of 11 events) | `lib/analytics.ts:362-368` passes `reserved_per_day`, `required_per_day` and `days_left` through, from `app/(tabs)/goals/new.tsx:481-487` | Band **inside the builder**, so the call site is unchanged: `reserved_per_day_band`, `required_per_day_band` = `amountBand()`, `currency_iso`, and `days_left_band` ∈ `<7`, `7-30`, `31-90`, `91-365`, `365+`. Keep `outcome` and `priority`. The builder adds an optional `currency` param; the call site passes `currencyCode`, which is in scope there (`new.tsx:470`). |
| P2 | `goal_invite_shared.invite_code` is a bearer code that lets anyone join (GM-22) | `lib/analytics.ts:371-372`, called at `app/(tabs)/goals/new.tsx:565` | Builder becomes `goalInviteShared()` with no props. The intent-before-Share timing is unchanged and documented as intent; the share outcome belongs to the growth designer. |
| P3 | `product_discovery_view.query` is text the AI extracted from the user's chat | `lib/analytics.ts:1008-1009`, called at `app/assistant/[id].tsx:2956-2970` | `{ query_source: 'item_query' \| 'item_label' \| 'default', count }`. The call site passes which fallback produced `query`. |
| P4 | Exit-survey `detail` free text under an identified user (ID-03) | `lib/analytics.ts:751-754`, from `lib/exitSurvey.ts:46-59` | `{ reason, has_detail: boolean, was_pro }`, mirroring `pmf_survey_answered.has_reason` (`lib/pmfSurvey.ts:98-104`). The text still goes only to Supabase `exit_surveys`; `account_delete` rows stay anonymous. |
| P5 | `bnpl_marked.provider` is user-typed (EXP-19) | `lib/analytics.ts:1137-1138`, called at `components/QuickSubscriptionModal.tsx:229` and `components/SubscriptionCarousel.tsx:531` | `{ has_provider: boolean }` |
| P6 | Client check-in events carry a merchant and exact saving (ID-04, PRIV-1) | `checkin_opened.merchant` at `app/assistant/[id].tsx:3446-3450`; `checkin_advised.est_monthly_saving` at `:3258-3263` | Drop `merchant`. `est_monthly_saving_band` + `currency_iso` (from `checkin.currency_code`, in scope at `:3250`). |
| P7 | `selfclaim_finalized` sends exact amounts | `app/split-bill/[id].tsx:746` | `unclaimed_band`, `unclaimed_total_band`, `currency_iso` |
| P8 | Raw error messages (ID-18, GM-23) | `push_token_register_failed.reason` (`lib/notificationService.ts:170-172`); `checkin_error.reason` (`app/assistant/[id].tsx:3277-3281`); `referral_redeem_failed.reason` (`lib/referral.ts:343`); `onboarding_offer.reason` (`components/onboarding/OfferStep.tsx:193`, from `result.error`) | `error_code` (+ `error_status`) through `errorCode(err)` and `purchaseErrorCode(code)` (§4.3). `purchasePackage` (`lib/subscription.ts:607-657`) gains an additive return field, `errorCode`, from `e.code`. `scripts/ops/scorecard/health_failures.hogql` only counts these events, so nothing downstream breaks [V]. |
| P9 | Sentry tag `ai_error_code` carries the raw message | `lib/gemini_v2.ts:237`; callers `:250`, `:740`, `:744` pass `code: msg` | Pass `errorCode(error)` as the tag. Sentry `beforeSend` already scrubs the message (`lib/sentry.ts:102-113`); tags are not scrubbed. |
| P10 | Autocapture ships ids through `testID` (CORE-05, ID-19) | `lib/posthogAutocapture.ts:10` `propsToCapture: ['testID','ph-label']`; 95 dynamic testIDs, e.g. `family-add-friend-${f.user_id}` at `app/family/index.tsx:808` | **Drop it, do not scrub (D6).** `propsToCapture: ['ph-label']`. Reasons: (a) no consumer reads `attr__testID`; `scripts/posthog/launchQueries.cjs:112-141` uses only `attr__ph-label` and the tag-name fallback [V]. (b) testIDs are test hooks; `ph-label` (236 static labels) is the designed analytics vocabulary. (c) A scrubber would need a heuristic that drifts with every new testID, and SDK `before_send` is fail-open on throw. All 7 dynamic `ph-label` expressions are enum-derived [V], so they stay. Historic `elements_chain` keeps old testIDs (§4.4). |
| P11 | `paywall_viewed.route` uses a weaker normaliser | `components/ProPaywallModal.tsx:100-107,199` `routePatternFrom` | Use `normalizeScreenPath` (`lib/screenTimer.ts:49-72`) and delete the duplicate |
| P12 | `merchant_hash` is a reversible pseudonym (EC-15) | `lib/analytics.ts:1223-1229` on `scan_subscription_*` | Recommend dropping it (low; OWNER decision because it removes a possible dedupe key) |
| P13 | `checkin_id` and `request_id` are pseudonymous DB ids | several call sites | **Keep.** Documented as join keys. The merchant no longer ships, so the id alone carries no content. |

### 4.2 Server fix, PREPARED only (OWNER deploys)

`supabase/functions/atlas-checkin/index.ts:726-730` sends `checkin_pushed` with `merchant: candidate.merchantKey` (SN-06, D14). Prepared change:
- Remove `merchant`.
- Add `source: 'atlas_checkin'` and a deterministic `uuid`, so the event is safe to retry.
- Add a 5 s `AbortController` timeout to `captureAnalytics` (`:492-520`), matching the webhook's dedupe pattern (SN-05).

OWNER: deploy the edge function. Atlas-checkin enablement and cron status are unknown (critic §7.2); deploying changes nothing if the cron is off.

### 4.3 Error-code vocabulary (closed, in `lib/analyticsPolicy.ts`)

The `error_code` values are: `network`, `timeout`, `offline`, `auth`, `permission`, `not_found`, `conflict`, `constraint`, `rate_limited`, `pro_required`, `server`, `bad_request`, `cancelled`, `store_pending`, `store_not_allowed`, `store_unavailable`, `store_already_owned`, `store_ineligible`, `store_problem`, `store_config`, `push_no_fcm`, `push_permission`, `parse` and `unknown`.

Mapping order (first match wins). Message text is only *inspected* on the device and is never sent:
1. RevenueCat `PURCHASES_ERROR_CODE` (verified enum, `@revenuecat/purchases-typescript-internal`):

   | RC code | `error_code` |
   |---|---|
   | `1` | `cancelled` |
   | `20` | `store_pending` |
   | `3` | `store_not_allowed` |
   | `5` | `store_unavailable` |
   | `6`, `7`, `13` | `store_already_owned` |
   | `18` | `store_ineligible` |
   | `10`, `35` | `network` |
   | `11`, `14`, `17`, `23`, `24`, `33` | `store_config` |
   | `15` | `conflict` |
   | `2`, `8`, `9`, `12`, `16`, `29`, `30`, `32` | `store_problem` |
   | anything else | `unknown` |

2. HTTP status (FunctionsHttpError, PostgREST):

   | Status | `error_code` |
   |---|---|
   | 400, 422 | `bad_request` |
   | 401 | `auth` |
   | 402 | `pro_required` |
   | 403 | `permission` |
   | 404 | `not_found` |
   | 409 | `conflict` |
   | 429 | `rate_limited` |
   | ≥ 500 | `server` |

   The status itself is sent as `error_status`.
3. Postgres code:

   | Code | `error_code` |
   |---|---|
   | `23505` | `conflict` |
   | `23514` | `constraint` |
   | `42501` | `permission` |
   | `PGRST301` | `auth` |
   | `PGRST116` | `not_found` |

4. Message shape:

   | Message matches | `error_code` |
   |---|---|
   | `/network request failed\|fetch failed\|ENOTFOUND\|ECONN/i` | `network` |
   | `/timeout\|timed out\|AbortError/i` | `timeout` |
   | `/FirebaseApp\|FCM\|google-services/i` | `push_no_fcm` (the likely Android push root cause, GM-03) |
   | `PRO_REQUIRED` | `pro_required` |

5. Anything else → `unknown`.

### 4.4 Live data and settings (OWNER)

- **PostHog GeoIP (LIVE-21, critic §3.11).**
  - City, postal code and lat/long are added to every app event, which is not disclosed in `PRIVACY_POLICY.md:51-89` or the iOS manifest.
  - Two scorecards and the email cohort script read `$geoip_country_code` (`scripts/ops/scorecard/acquisition_first_opens.hogql:36`, `funnel_prelogin.hogql:19`, `scripts/email/build-cohort.mjs:167`) [V].
  - **Recommended:** OWNER adds a PostHog ingestion property filter after GeoIP that drops `$geoip_city_name`, `$geoip_postal_code`, `$geoip_latitude`, `$geoip_longitude` and their `$initial_*` person twins, keeping country. Also update the privacy-policy disclosure.
  - **Fallback:** client `disableGeoip: true` in `lib/posthog.ts` (a supported option, `@posthog/core/dist/types.d.ts:125`). This is OTA-safe, but those queries must then switch to `market_device` or the locale region.
- **Historic sensitive values already stored** (invite codes, merchant names, exact amounts, survey free text, testIDs with ids, raw-uuid screens from bundles before 29 Sep):
  - OWNER decision: leave them, or delete the affected events.
  - PostHog has no simple per-property deletion; event deletion goes through person deletion or a data-management request.
  - No client change can fix this retroactively.
- **Docs that are wrong (legal/OWNER).**
  - `LEGAL_SUBPROCESSORS.md:24-25` says a hashed id and a Sentry user id. The code sends the raw uuid and no Sentry user.
  - The iOS privacy manifest still declares third-party-advertising tracking (ID-10).
  - `PRIVACY_POLICY.md:195` promises deletion within 30 days (see §5.4).

---

## 5. Identity

### 5.1 Lifecycle: what happens today and what changes

| Transition | Today [V] | Change |
|---|---|---|
| First launch, anonymous | A device distinct_id. Personless until `initInstallAttribution` calls `setPersonProps` about 3.8 s in (CORE-13). `$autocapture` bypasses the person flag (live H). | None. Documented: "persons ≠ accounts"; join on `$is_identified`/sign-up. |
| Anonymous Supabase session (onboarding scan) | Never identified (`AuthContext.tsx:268`); the device id is kept on `SIGNED_OUT` from anonymous (`:462-474`) | None. This is correct, and tests cover it. |
| Sign-up / sign-in (real user) | `identify(user.id, {$set_once:{first_seen_at: created_at}})` on **every** `applySession` (`:261-277`): launch, hourly `TOKEN_REFRESHED`, `USER_UPDATED`. Each call produces a `$set` and a flag reload (ID-15). | Identify only when `posthog.getDistinctId() !== authUser.id`. The first identify still sets `first_seen_at`. |
| Income-mode person property | `identifyUser(user.id, {income_mode})` with `$set_once.first_seen_at = new Date()` (`lib/analytics.ts:65-94`). This defeats the SDK dedupe hash and gives `first_seen_at` two meanings (CORE-15). | `setIncomeModeProperty` calls `setPersonProps({income_mode})` only when `posthog.getDistinctId() === user.id`, the same "still the same person" guard as `lib/analyticsTraits.ts:50-57`. `identifyUser` no longer stamps `first_seen_at`. `first_seen_at` keeps one meaning: account `created_at`. |
| Onboarding email sign-up | `SavePlanScreen.tsx:268-290` calls `signUp()` and fires only `signup_method_selected`. `sign_up` only fires if the confirm link is opened within 60 s (ID-01, D10). | `markSignUpOnce('email')` after a successful `signUp()`, the documented email semantics already used by `app/(auth)/signup.tsx:84` (submit time, before verification). CHANGELOG `code_path_fix`. Coordinate with the activation designer. |
| Profile sign-out | §5.2 | §5.2 |
| Server-side or expired sign-out | `SIGNED_OUT` → `reset()` + `registerDeviceMarket()`. No AsyncStorage clear. | `identity_reset{cause:'server_or_expired'}` before reset; `afterAnalyticsReset()` after. |
| Account switch without `SIGNED_OUT` (A → B) | No reset. `identify(B)` makes PostHog treat A as an "anonymous" id (ID-14). | §5.3 |
| Account deletion | §5.4 | §5.4 |
| Reinstall | The PostHog file and AsyncStorage are gone. A new anonymous id. `Application Installed` fires again (it is not a store install). | None in v2. Reinstall can be derived for signed-in users: a person with more than one `Application Installed` or more than one merged device id. Unknowable for installs that never signed in, unless a keychain identifier is added, which is not proposed (privacy). Dashboards label "first opens" as including reinstalls (D27). |
| Shared device | A signs out → reset → a new anonymous id → B identifies and merges the anonymous events since then. Correct. Attribution caveats (GM-17/18) belong to the growth designer. | None. Documented. |

### 5.2 Profile sign-out: verified, then measured, with no change to what is cleared

Verified [V]:
- The `_doSignOut` sequence is `resetProSyncState()`, then `await AsyncStorage.clear()`, then `supabase.auth.signOut()` (`app/(tabs)/profile.tsx:418-433`).
- There is no `sign_out` event; that only exists in `AuthContext.signOut`, `context/AuthContext.tsx:741`. Live: 2 vs 58 `sign_in` in 90 days (critic §3.2).
- **Reset does happen**, indirectly. `signOut()` → `_removeSession()` → `SIGNED_OUT` → `posthog.reset()` at `AuthContext.tsx:468`, because the session was not anonymous.
- **Exception:** if `signOut` fails with a non-401/403/404 error (for example when offline, `@supabase/auth-js` `_signOut` returns the error before `_removeSession`), there is no `SIGNED_OUT` and no reset. AsyncStorage has *already* been cleared at that point (product defect B2).
- The SDK's own file (`.posthog-rn.json`, expo-file-system) is **not** touched by `AsyncStorage.clear()`.

Design, analytics only:
1. `_doSignOut(surface: 'profile' | 'delete_save_step' = 'profile')`. The delete-flow route at `profile.tsx:483` passes `'delete_save_step'`.
2. Before `AsyncStorage.clear()`, read `getPendingCount()` and `getDeadLetterCount()` (`lib/offlineQueue.ts:163,187`) with a **250 ms bound** through `Promise.race`; a timeout or error gives `unknown`. Then `track('sign_out', { surface, clears_local_data: true, unsynced_expenses_band, parked_expenses_band })`.
   - This is a bounded local read, not a network call. The button already shows a spinner (`setLoggingOut(true)`).
   - This measures the data-loss defect (B1) without changing behaviour.
3. `noteIdentityResetCause('user_sign_out')`. This is an in-memory timestamp that the `SIGNED_OUT` handler reads, giving `identity_reset{cause}`; with no fresh note, the cause is `server_or_expired`.
4. `AuthContext.signOut` (`:741`) gets `surface: 'username_gate'` and `clears_local_data: false`, and also notes the cause.
5. Unchanged: what is cleared, the order, the alerts, the RevenueCat/notification omissions (B3).

### 5.3 Account switch (A → B with no `SIGNED_OUT`)

In `applySession`, when the previous user id is non-null, differs from the next, and the previous session was not anonymous:

`track('identity_reset', {cause:'account_switch'})` → `posthog.reset()` → `afterAnalyticsReset()` → then the existing `warmAuthenticatedServices` identifies B.

`__tests__/authContextTokenRefresh.test.tsx:488` (the different-user case) gets an assertion that reset is called once. An anonymous → real upgrade keeps the device id, as today.

### 5.4 Account deletion

Client (analytics only):
1. `recordDeleteSurveyOnce` is unchanged; it records intent (`profile.tsx:506`).
2. After `delete-user` resolves, and **before** `finalizeLocalCleanup` (`profile.tsx:509-516`), emit `account_deletion_result`: `deleted`, or `failed` with `error_code`/`error_status` from the parsed error, or `unconfirmed_timeout` on the 30 s timeout path. It lands on the user's distinct_id.
3. Note the cause `account_deleted`, so the `SIGNED_OUT` handler emits `identity_reset{cause:'account_deleted'}`.

PostHog person deletion is an OWNER/server process. PostHog keeps the person and events today (ID-02); the policy promises removal within 30 days (`PRIVACY_POLICY.md:195`).
- **Not inline in `delete-user`.**
  - It would need a broad-scope personal API key as an edge-function secret.
  - It would race the device queue: `reset()` keeps queued events with the deleted user's distinct_id (`posthog-core.js:90-101`), so they would re-create the person after deletion.
- **Prepared script** `scripts/posthog/delete-deleted-persons.mjs`, run by the OWNER weekly:
  1. Dry-run by default; `--apply` is required.
  2. Candidates are identified persons whose distinct_id is a uuid **with no `auth.users` row**. This is a service-role read-only SELECT, the strongest gate; it also covers deletions before v2.
  3. Only candidates whose last event is at least 7 days old.
  4. Before deleting, write an **aggregate-only** snapshot (weekly counts by deletion reason, `$os_name`, tenure band; no ids) to the local data folder, so churn-by-deletion survives (critic §3.3 survivorship).
  5. Delete through the PostHog persons API with `delete_events=true`.
  6. Re-run the next week to catch late queued events.
- OWNER provides `POSTHOG_PERSONAL_API_KEY` with person-write scope (scripts already read this key name for reads, live.md header) and decides cadence and snapshot retention.
- RevenueCat customer deletion is out of scope; noted.

### 5.5 Queued-event ownership (reset keeps the queue): consequences

1. **Correct attribution.** distinct_id, super properties and timestamp are fixed at capture (`posthog-core.js:195`, `prepareMessage`). A's queued events still land on A after B signs in.
2. **Deletion race.** See §5.4: the 7-day delay plus a re-run.
3. **Opt-out.** `_flush` does not check `optedOut` (`posthog-core-stateless.js:576-635`), so events queued before opt-out still send unless purged (§8).
4. **`reset()` clears `opted_out`**, so opt-out must be re-applied in `afterAnalyticsReset()` (§8).
5. **Shared device.** The queue file sits in the app sandbox. By policy it holds no content, so the next user cannot read anything sensitive.

### 5.6 Activation and sign-up guards wiped by `AsyncStorage.clear()` (D13)

- [V] `analytics:activated_v1` and `analytics:signup_v1` are per-install keys wiped by Profile sign-out and by deletion.
- So `activated` re-fires for the same person (live: 3 persons with 2 events in 90 days), and never fires for a second account after a server sign-out.
- The same key also gates PMF eligibility, the first-days quiet period and the rating push (`lib/pmfSurvey.ts:29`, `lib/firstDaysGate.ts`). Moving or changing the key would change product behaviour, so it is not done.

Measurement rule:
- First useful outcome per person = the person property `activated_at`, which is `$set_once` (first write wins; a re-fire after a merge cannot overwrite it), **or** the minimum timestamp of the canonical value events. The activation designer owns that definition.
- `activated` is recorded as `legacy` with documented semantics: "first value moment on this install since the last local clear".
- `sign_up` truth for counts is the DB (`auth.users`, excluding anonymous). PostHog `sign_up` is for funnel steps only.

### 5.7 Client purchase events: billing truth stays on the server

- In `purchasePackage` (`lib/subscription.ts:607-657`), additive return fields come from `customerInfo.entitlements.active[ENTITLEMENT_ID]`:
  - `isSandbox` [V `customerInfo.d.ts:79`];
  - `store` [V `:67`];
  - `periodType` (already read);
  - `errorCode` on failure.
- Client `subscription_started` (`ProPaywallModal.tsx:422`, `OfferStep.tsx:158`) and `free_trial_started` gain these additive properties:

  | Property | Value |
  |---|---|
  | `source` | `'client'` |
  | `is_trial` | boolean |
  | `period_type` | `'TRIAL'`, `'INTRO'` or `'NORMAL'` (RC values, same as the server) |
  | `store` | `'APP_STORE'`, `'PLAY_STORE'`, … (RC Store values, same as the server) |
  | `environment` | `'sandbox'` or `'production'`, lowercase, the same vocabulary as the server's `eventEnvironment()` (`supabase/functions/_shared/revenueCatAnalytics.ts:24-29`) |

  This is why the build environment is `app_environment` (D3).
- Rules in the catalogue:
  - Billing truth is `subscription_*` with `source='revenuecat_webhook' AND environment='production'`.
  - Client events mean "the purchase UI reached success", used for paywall funnels (with `source='client'`).
  - TestFlight purchases show as `environment='sandbox'` on the client too.
- The DST `Math.ceil` trial-length bug (`ProPaywallModal.tsx:419-420`) also drives reminder scheduling, so it goes to the backlog (B6) rather than an analytics-only patch.

---

## 6. Reliability

### 6.1 No-op client crash (CORE-08): confirmed

[V] `posthog-react-native/dist/PostHogProvider.js`:
- `useEffect(function(){ posthog.debug(debug) }, [debug, posthog])` runs unconditionally.
- On every touch end, `onTouchEndCapture` → `autocaptureFromTouchEvent` → `posthog.autocapture('touch', …)` (`dist/autocapture.js`).

`createNoopClient` (`lib/posthog.ts:36-57`) has neither member. If `new PostHog()` throws (the case the fallback exists for, `lib/posthog.ts:16-19,59-65`), the effect throws a TypeError inside `<ErrorBoundary>` (`app/_layout.tsx:1387-1439`) and the app shows the error screen. Every suite mocks `lib/posthog`, so this path was never exercised.

Fix:
- Explicit members with correct return types:

  | Member(s) | No-op returns |
  |---|---|
  | `debug`, `autocapture`, `capture`, `screen`, `identify`, `register`, `unregister`, `reset`, `setPersonProperties`, `alias`, `group`, `groupIdentify`, `optIn`, `optOut`, `setPersistedProperty`, `reloadFeatureFlags` | nothing (`undefined`) |
  | `flush`, `shutdown`, `ready` | `Promise.resolve()` |
  | `getDistinctId`, `getSessionId` | `''` |
  | `getPersistedProperty`, `getFeatureFlag` | `undefined` |
  | `isFeatureEnabled` | `false` |
  | `on` | an unsubscribe function `() => {}` |
  | `optedOut` | `true` |

- Wrapped in a `Proxy` whose `get` returns a no-op function for any unknown member, and `undefined` for `then`, so the object is never treated as a thenable.
- Tests in `__tests__/posthogNoopClient.test.tsx`:
  1. `jest.doMock('posthog-react-native')` with a default export whose constructor throws. Then `require('../lib/posthog')` yields a client.
  2. Render `<PostHogProvider client={noop} autocapture={POSTHOG_AUTOCAPTURE_OPTIONS}>` and fire a touch end. No throw.
  3. Every function the app calls on `posthog` (a grep-derived list) exists on the no-op.

Also:
- `screen()` (`lib/analytics.ts:150`) wraps the SDK promise as `Promise.resolve(posthog.screen(...)).catch(() => {})`, since today only synchronous throws are caught (core §3).
- Missing host: `host: host || 'https://eu.i.posthog.com'`. The project is EU, and the SDK default is US (`posthog-core-stateless.js:92`). This is a code constant, not a new env var, so it does not add to the `.env` crash class. OWNER to confirm the ingest host.

### 6.2 Queue and batch behaviour (documented), measurement and one safe config change

Documented [V] (`lib/posthog.ts:20-33` equals the SDK defaults):
- `flushAt` 20, `flushInterval` 10 s, `maxBatchSize` 100, `maxQueueSize` 1000, `requestTimeout` 10 s.
- `fetchRetryCount` 3 and `fetchRetryDelay` 3 s, fixed, no backoff: 4 attempts.
- The queue is persisted in `.posthog-rn.json` in the documents directory. It survives restarts, `reset()` and `AsyncStorage.clear()`, but not a reinstall.
- A flush also runs on every AppState change.
- On overflow the **oldest** event is dropped silently (`posthog-core-stateless.js:478-481`).
- A **network error keeps the batch.** **Any HTTP error after retries removes the batch** (`:627`), including 5xx and 429. A 413 halves the batch size and retries.
- `timestamp` and `uuid` are fixed at enqueue.
- Live: device-queue lag p50 4 s, p90 10 s, 2.8% over 1 h; the ingestion tail reaches 16 days (live.md E).

Measurement (D9):
- In `lib/analyticsHealth.ts`, started from `app/_layout.tsx` next to `registerDeviceMarket()`:
  - `posthog.on('error', err => err?.name === 'PostHogFetchHttpError' ? h.httpDrops++ : h.networkErrors++)`. The error class names and `.status` are verified at `posthog-core-stateless.js:38-60`, and `on()` is public.
  - In `before_send`, `queueLength()` = `client.getPersistedProperty('queue')?.length`. This is a public method that reads the preloaded in-memory cache; the enum `PostHogPersistedProperty.Queue` = `"queue"` is not re-exported by the RN package, so the string literal is used with a typeof guard. A length ≥ 1000 means `h.overflow++`.
  - On the first `background` with `httpDrops + overflow + shed + policyFailures > 0`, emit `analytics_delivery_issue` once per process.

Config (D9):
- **No numeric changes in v2.**
  - Raising retries only helps 5xx and 429, which have not been observed.
  - A larger queue makes the synchronous full-file write on every event (CORE-20) bigger.
  - Revisit if `analytics_delivery_issue` shows HTTP drops in more than 0.5% of weekly active devices.
- **One safe change: autocapture backpressure.**
  - `before_send` returns `null` for `$autocapture` when `queueLength() >= 600`, and counts `h.shed++`.
  - `$autocapture` is about 50% of events (live.md A). During a long offline stretch it would otherwise push early `transaction_logged` events out as the "oldest".
  - It only acts when the queue is already 60% full, so it is a no-op for nearly everyone.
  - The SDK `before_send` accepts an array (`posthog-core.js:777-797`).

`before_send` order (each step never throws; the SDK is fail-open per function, `:780-797`):

```
[ optOutGate, scrubLifecycleUrls (existing), autocaptureBackpressure, policyBackstop, withOccurrenceContext ]
```

### 6.3 Dev, preview and simulator traffic written to production

- The local `.env` carries the production token, so Metro and simulators write to project 156279 (critic §3.9).
- Lead decision: tag, don't block. Every event carries `app_environment` and `$is_emulator` (§2.1).
- Dashboard predicate for the dashboards designer: `properties.app_environment = 'production' AND coalesce(properties.$is_emulator, false) = false`, plus the existing `is_internal` person filter.
- Events from schema 1 cannot be separated; label them as such.
- OWNER: add the same predicate to the PostHog project's test-account filter (a live setting).
- An optional OWNER alternative: `disabled: __DEV__ && extra.posthogDevCapture !== true`. Not proposed by default.

### 6.4 `check-env` POSTHOG exemption

`scripts/check-env.js:69-83` still lets a native production build ship without `POSTHOG_HOST`/`POSTHOG_PROJECT_TOKEN`; the OTA gate requires both. **Backlog B5** (do not change build gates here). The EU host default in §6.1 removes the wrong-region half of the risk; the missing-token half (silently disabled) remains until the gate is tightened.

---

## 7. Optional feedback prompt (disabled by default)

### 7.1 Placement and trigger (v1: expense journey only)

- **Trigger.**
  - `EXPENSE_LOGGED_EVENT` (`lib/expenseLoggedEvents.ts`) is emitted only after the row **and** the balance change are committed (online Quick Expense save, `components/QuickExpenseModal.tsx:632`).
  - The expense designer adds `journey_id` to its payload (additive).
  - Offline-queued saves, voice/Siri (hands-free context), Atlas proposals (in chat) and scan imports are **not** eligible in v1; later journeys get their own question sets.
- **Timing.** Show at **T + 8 s**:
  - after `ExpenseLoggedToast` (`LOGGED_TOAST_MS` = 6 s, `components/ExpenseLoggedToast.tsx:58`);
  - after the 10th-expense review ask slot (`EXPENSE_REVIEW_DELAY_MS` = 6.5 s, `lib/reviewMoments.ts:26`).
- **Cancelled when:**
  - Undo was used (one additive call next to the existing `cancelPendingExpenseAskForReview` in the toast);
  - the app left the foreground;
  - the vault locked;
  - the user started another journey.
- **Host.**
  - `components/FeedbackPromptCard.tsx`, mounted once in `app/_layout.tsx` next to `<ExpenseLoggedToast />` (`:1093`), in the same top slot (below the status bar).
  - It is a toast-like absolute card in a `pointerEvents="box-none"` container. It is **not** a `Modal` or a blocking `ScreenOverlay`, so it never captures taps outside itself and cannot become the transparent-modal "zombie" (memory gotcha).
  - The top position is deliberate: the toast's own header explains that the bottom slot covered "Add expense".

### 7.2 Eligibility (all must hold; otherwise `excluded` with the first failing reason)

1. Config enabled for the journey (§7.7). If disabled: **no event**.
2. Sampled in: a deterministic bucket `sha256(salt + userId)` via `expo-crypto.digestStringAsync`, mod 100 < `sample_pct`. Not sampled: no event.
3. A signed-in real user (not anonymous), and analytics not opted out (§8).
4. `audience`: `internal` requires `is_internal === true`, from a cached value exposed by `lib/analyticsTraits.ts`.
5. Account age ≥ `min_account_age_hours`, default 72, which is the same quiet period as `lib/firstDaysGate.ts` (`FIRST_DAYS_MS`).
6. Not stopped permanently: `hasSeenNudge(userId, 'feedbackPromptStopV1')`. It fails closed (`lib/featureNudges.ts`) and is cached per session.
7. Frequency and cooldowns pass (§7.3).
8. No other ask in this foreground session (ask-slot registry, §7.3).
9. No error in the last 5 minutes (registry: any event with `error_code`, or a name ending `_failed` or `_error`).
10. At display time:
    - AppState `active` for at least 1 s (excludes OS permission dialogs, which make the app `inactive`);
    - keyboard hidden;
    - vault unlocked;
    - current route (`lib/currentRoute.getCurrentRoute`) is a tab root;
    - not the 10th expense (`EXPENSES_FOR_REVIEW`), whose slot belongs to the review ask;
    - Undo not used.
11. **Holdout.** `holdout_pct` of moments that would otherwise show become `excluded{reason:'holdout'}`. This measures whether asking changes logging.

### 7.3 Frequency cap, cooldown, dismissal memory

**Hard floors in code** (config can only make asks rarer):
- At most one feedback ask per foreground session.
- Never within 3 days of the previous feedback ask.
- Never in a session that already showed another ask.
- Never after an error, while typing, during Undo, or during a purchase or permission prompt.

**Configurable defaults:**

| Setting | Default |
|---|---|
| `journey_cooldown_days` | 14 |
| `global_cooldown_days` | 7 (across all journeys) |
| `max_asks_per_60d` | 3 |

**Ask-slot registry** (`lib/analyticsContext.ts`, in memory, with no edits to other flows):
- `track()`/`emit()` note the time of any **ask-exposure** event: `review_prompt_requested`, `pmf_survey_shown`, `notif_preprompt_shown`, `paywall_viewed`, `pro_welcome_shown`, `feature_tour_shown`, `whats_new_shown`, `weekly_sts_intro_shown`, `retention_save_shown`, `atlas_memory_prompt_shown`, `coach_style_prompt_shown`, `roast_prompt_shown`, `promo_offer_shown`, `scan_subscription_prompt_shown`, `checkin_gate_shown`, `signup_prompt_viewed`, `scan_gift_shown`, `onboarding_offer`.
- An ask in the last 30 minutes blocks the slot.
- The registry also notes error events (rule 9).

**Dismissal memory:**

| User action | Effect |
|---|---|
| Answered | Journey cooldown + global cooldown |
| "Not now" | Global cooldown extended to 30 days |
| 2 consecutive non-answers (not now or ignored) | 90 days |
| 3 lifetime "Not now" | Permanent stop: `markNudgeSeen(userId, 'feedbackPromptStopV1', 'dismissed')` in the existing `user_nudge_state` (composite PK, RLS own rows, `reason` CHECK ∈ dismissed/acted [V]). It survives reinstall and sign-out. No migration; `NUDGE_KEYS` gains one constant. |

Local state lives at AsyncStorage `@stashai:feedback_prompt_v1:<userId>`:

```
{ lastShownAt, perJourney: { expense_log: lastShownAt },
  shownAt: [≤ 60 days], consecutiveNonAnswers, lifetimeNotNow }
```

Profile sign-out wipes it. That is acceptable: the permanent stop is in the database, and sign-outs are rare.

### 7.4 Question and reason codes (controlled, no free text)

One question per prompt; config picks which one. Copy goes through the i18n system (8 languages, including Arabic). There are no template literals, labels use explicit `translateUiString`, and strings are added to `autoStrings.ts`, following the repo's i18n gotchas.

**`expense_log.intent` v1 (default).** Title "Quick question". Question "What were you doing just now?"

| code | label |
|---|---|
| `just_bought` | Logging something I just bought |
| `catching_up` | Catching up on earlier spending |
| `checking_left` | Seeing what I have left to spend |
| `trying_app` | Just trying the app |
| `other` | Something else |

**`expense_log.ease` v1 (alternative).** Question "How was logging that?"

| code | label |
|---|---|
| `easy` | Easy |
| `ok` | OK |
| `fiddly` | Fiddly |

Option order is shuffled per showing, except `other`, which stays last. `first_option` is recorded, to measure primacy bias.

### 7.5 UI and accessibility (PRINCIPLES.md and interaction-principles.md)

- **One primary action rule.** The card has **no filled button**: answers are equal-weight outlined chips, and "Not now" is a quiet text link (no "Done" label: memory gotcha). It never competes with the dashboard's filled **Add expense**.
- **Size and large text.**
  - Chips have a minimum height of 44 pt and wrap (`flexWrap`).
  - At `PixelRatio.getFontScale() >= 1.35` they stack one per row at full width.
  - No fixed heights, and `allowFontScaling` stays on.
- **RTL.** `marginStart`/`End` and `paddingStart`/`End`, `textAlign: 'auto'`, no directional icons. Row direction flips through `I18nManager`.
- **Screen reader.**
  - When shown and `AccessibilityInfo.isScreenReaderEnabled()`, announce politely, once: "Quick question. What were you doing just now? Answer options follow."
  - Focus is not moved and `accessibilityViewIsModal` is not used.
  - The header uses `accessibilityRole="header"`. Chips use `accessibilityRole="button"` with a translated label equal to the option text and the hint "Sends this answer". "Not now" is a button.
  - **No auto-hide while a screen reader is on.** The card stays until it is answered or the user navigates away.
- **Reduce motion.** With `isReduceMotionEnabled`, the card appears without animation.
- **Lifetime.**
  - For sighted users it auto-hides after 20 s → `dismissed{how:'ignored_timeout'}`.
  - On answer it shows "Thanks." for 1.5 s, announced, then hides.
  - On background → `dismissed{how:'backgrounded'}`; on navigation → `dismissed{how:'navigated_away'}`.
- **Autocapture.** Mark the card `ph-no-capture` [V: the SDK aborts the whole touch capture when any ancestor has it, `autocapture.js`]. This avoids duplicate `$autocapture` events; the explicit events carry the answer.

### 7.6 Events (canonical, `feature: 'feedback'` added to the registry)

| Event | Props |
|---|---|
| `feedback_prompt_shown` | `journey` (enum `expense_log`), `question` (`intent` / `ease`), `question_v` (int), `prompt_id` (local_id), `journey_id?` (local_id), `first_option` (enum of codes), `sr` (bool, screen reader on), `font_scale_band` (`<1.15`, `1.15-1.35`, `1.35+`), `arm` (`shown`) |
| `feedback_prompt_answered` | `journey`, `question`, `question_v`, `prompt_id`, `journey_id?`, `answer` (enum: the union of codes, validated against the question), `answer_ms_band` (`<3s`, `3-10s`, `10s+`) |
| `feedback_prompt_dismissed` | `journey`, `question`, `prompt_id`, `how` (`not_now`, `ignored_timeout`, `navigated_away`, `backgrounded`, `undo`) |
| `feedback_prompt_excluded` | `journey`, `reason` (`opted_out`, `audience`, `too_new`, `stopped`, `cooldown`, `cap`, `session_ask`, `recent_error`, `busy` (keyboard, not a tab root, route changed), `vault_locked`, `undone`, `tenth_expense`, `config_unavailable`, `holdout`). Only for sampled-in users with the prompt enabled, at most 1 per journey per local day; `holdout` is always sent. |

Every event carries the automatic context (§2) and links to observed behaviour through `journey_id`. Answers stay in PostHog only (reason codes); there is no Supabase table and no migration.

### 7.7 Rollout control (D10)

**Today [V]:**
- Build-time flags: `extra.featureFlags` in `app.config.js`, read by `lib/featureFlags.ts`. Changing one needs an OTA.
- Server kill-switch rows: `summer_config`, `giveaway_config`.
- `public.app_config`, key/value jsonb. RLS gives SELECT to anon and authenticated, and **no client writes** (`supabase/migrations/20260921120000_app_config_min_supported_build.sql`). It is read with a 1 h AsyncStorage cache and a timeout in `lib/appUpdate.ts:346-385`.
- PostHog feature flags are never read by the app.

**Chosen: an `app_config` row `feedback_prompt_v1`.**
- Lower risk than an OTA flag (the kill switch is one SQL update, effective within 1 h or at the next launch).
- Lower risk than PostHog flags (no new client dependency on flag loading).
- Read with the `appUpdate` pattern, **but fail closed**: a missing row, read error, timeout or bad shape all mean disabled. Every field is clamped to the hard floors.

```json
{ "enabled": false,
  "audience": "internal",
  "journeys": { "expense_log": { "enabled": true, "question": "intent", "sample_pct": 0, "holdout_pct": 20 } },
  "min_account_age_hours": 72, "journey_cooldown_days": 14, "global_cooldown_days": 7,
  "max_asks_per_60d": 3, "salt": "fp-2026-10" }
```

**Stages** (OWNER runs SQL with the service role; a PREPARED file `supabase/manual/feedback_prompt_v1.sql`, **not** a migration):

| Stage | Setting | Exit gate |
|---|---|---|
| 0 | Code shipped dark (no row) | Release-device QA from §9 passes |
| 1 | `enabled:true, audience:'internal', sample_pct:100` | Device QA on iOS and Android, VoiceOver and TalkBack, Arabic, large text |
| 2 | `audience:'all', sample_pct:10` | 2 weeks. No drop in next-7-day expense saves for shown vs holdout. Response rate ≥ 15%. |
| 3 | `sample_pct:25–50` | Owner decision |

Kill: `enabled:false`.

### 7.8 Response-bias reporting (for the dashboards designer)

- **Denominator funnel.** Qualifying journeys (sampled-in) → not excluded → shown → answered. Show exclusions by reason, plus the holdout.
- **Response rate by stratum:**
  - `$os_name`;
  - tenure band (account age at the event);
  - activity band (expense saves in the prior 7 days);
  - `entry`;
  - `local_hour` band;
  - `ota_update_id`;
  - question variant.
- **Two answer distributions**, always side by side:
  1. raw;
  2. post-stratified, weighting answers by 1 / response rate within each stratum.
- **Selection check.** Compare answerers, shown non-answerers and holdout on observed next-7-day saves and D7 return.
- **Effect of asking.** Compare shown with holdout. If asking reduces logging, roll back.
- **Labelling.**
  - Suppress cells with fewer than 30 answers; show Wilson intervals.
  - Every chart is labelled "Self-reported. Completed journeys only (abandoners not asked), signed-in users ≥ 72 h old. n = …, response rate = …".
  - `trying_app` answers flag low-intent sessions; report them, do not drop them.

---

## 8. Preferences and opt-out

**What exists [V]:**
- No user-facing analytics control. The Profile footer has only Privacy and Terms links (`app/(tabs)/profile.tsx:843-861`).
- Analytics starts at module load, before any notice.
- `optOut`/`optIn` are never called.
- The policy basis is "Legitimate Interests" (`PRIVACY_POLICY.md:110`); rights are exercised by email.
- SDK behaviour:
  - `optOut()` persists `opted_out` in the SDK file;
  - `enqueue` drops new events while it is set;
  - `_flush` still sends queued events;
  - `reset()` clears `opted_out` (`posthog-core-stateless.js:135-144,471-490`; `posthog-core.js:90-101`).

**What is missing:**
- a control;
- a notice;
- persistence across `reset()` and `AsyncStorage.clear()`;
- a queue purge;
- server-side respect (`revenuecat-webhook`, `atlas-checkin`).

**Recommendation (OWNER decision; legal review owed).** A Profile → Privacy row "Share app usage analytics", a switch that is **on** by default, with one line of explanation.

When switched **off**:
1. `posthog.optOut()`.
2. Purge the queue: `client.setPersistedProperty('queue', [])`, a public method with a typeof guard, covered by a version-pinned test against 4.41.1.
3. Write the durable flag `analytics_opt_out_v1` to **SecureStore**. It is not wiped by `AsyncStorage.clear()`; per device. Also cache it in memory.
4. `optOutGate` in `before_send` returns `null` while the flag is set. This is belt and braces for the window between a `reset()` and its re-apply.
5. `afterAnalyticsReset()` calls `reapplyOptOut()`. At launch, the SDK's own persisted `opted_out` applies from the first event; an async SecureStore read re-applies it if a crash happened between a reset and its re-apply.
6. The feedback prompt is suppressed (`excluded{reason:'opted_out'}` is not sent, because the user opted out).
7. Sentry crash reporting is separate and unchanged.

When switched **on**: `optIn()`. There is no backfill.

Server events:
- Billing events keep flowing. They are the subscription ledger, and the recommendation is to disclose this.
- Making them respect the switch would need a `profiles.analytics_opt_out` column (a migration) read by both functions. OWNER decides.

---

## 9. Implementation plan

**PR 1, platform core (no UI change):**
1. `lib/analyticsPolicy.ts`, `lib/analyticsCatalogue.ts` (+ generated JSON), `lib/analyticsContext.ts`, `lib/analyticsHealth.ts`.
2. `lib/posthog.ts`: `customAppProperties`, the `before_send` array, the no-op fix, the EU host default, `bindClient`.
3. `lib/analytics.ts`:
   - `track()` gets catalogue validation and the sanitiser;
   - `emit()`;
   - `captureInternal` for `activated` and `sign_up`;
   - the `screen()` promise catch;
   - builder fixes P1–P5 and P7;
   - additive purchase properties;
   - `setIncomeModeProperty` hygiene.
4. Call-site fixes P6, P8, P9 and P11; `propsToCapture` (P10).
5. Identity: Profile `sign_out` + bands, cause notes, `identity_reset`, account-switch reset, `account_deletion_result`, identify-once guard, onboarding email `sign_up`.
6. `NetworkProvider` → `noteNetworkState`.
7. Tests from §3.7 and §6.1. Update the 3 existing suites only where expectations change: `posthogAutocapture` (`propsToCapture`), `analyticsFeatures` (scanner learns `emit(`), and `authContextTokenRefresh` (the switch reset).

**PR 2, feedback prompt (dark):** config reader, eligibility (pure and tested), state store, `FeedbackPromptCard`, events, i18n strings, one Undo-cancel hook in the toast. Tests cover eligibility, every exclusion reason and the floors.

**PR 3, opt-out:** only if the OWNER approves §8.

**OTA safety** (CLAUDE.md):
- Everything is JS-only.
- Every native module used (`expo-updates` ~29, `expo-crypto`, NetInfo, `expo-file-system`, `expo-localization`, `expo-secure-store`, `react-native-purchases`) is already in the shipped binaries from 2.2.4 on [I: confirm against the live 2.3.3 iOS build and the Android 2.3.x builds before `npm run ota:prepare`].
- No new env vars, so this design does not add to the `.env` fallback crash class.
- Gate on `npm run test:release` plus a release-device test. Never bare `eas update`.

**Release-device QA checklist** (PostHog Live events, with an internal device):

| Check | Expected |
|---|---|
| `$os_name` / `$os_version` | present |
| `$is_emulator` | `false` on a phone, `true` on a simulator |
| `ota_update_id` | equals the published update id |
| `app_environment` | `production` |
| `local_hour` | matches the phone clock |
| `utc_offset_min` | 60 in BST |
| `elements_chain` | no `attr__testID` |
| `goal_reserve_notice` | carries only bands |
| `sign_out` from Profile | carries bands |
| `identity_reset` | follows `sign_out` |
| Feedback prompt | not shown while the row is absent |

---

## 10. Backlog (product defects and non-analytics items; analytics only measures them)

| ID | Defect | Measured by | Recommended fix |
|---|---|---|---|
| B1 | Profile sign-out's `AsyncStorage.clear()` destroys the unsynced offline queue and the dead letter, after `transaction_logged`/`activated` already fired (critic §3.2) | `sign_out.unsynced_expenses_band`, `parked_expenses_band` | Before clearing: a bounded `flushQueueSafe()`. If rows remain, confirm "N expenses haven't synced. Sign out anyway?". Replace `clear()` with removal of user-scoped keys that keeps the queue keyed by `user_id`, flushed on that user's next sign-in. |
| B2 | Offline sign-out clears storage, then `signOut()` fails. The user stays signed in with wiped local state. | `sign_out` without a following `identity_reset` | Sign out first (`scope:'local'` fallback on error), then clear. |
| B3 | Profile sign-out skips RevenueCat `logOut` and the notification cancel (ID-07) | — | Route it through `AuthContext.signOut`, or call both. |
| B4 | `AsyncStorage.clear()` re-arms per-install gates (PMF eligibility, first-days quiet, rating push) | `activated` re-fires | Product decision. Make the gates user-scoped. |
| B5 | `check-env` lets native builds ship without the PostHog token or host | — | Make both required for production native builds (build gate, OWNER). |
| B6 | `trial_length` uses `Math.ceil` over milliseconds (DST), which also drives the trial reminder | — | Use `utils/calendarDays`. |
| B7 | The attribution record is not user-scoped (GM-18), and the "unknown" baseline `$set` (GM-17) | — | Growth designer |
| B8 | Privacy manifest, App Store label, subprocessors doc, policy (GeoIP, analytics purpose, deletion) | — | Legal / OWNER |
| B9 | `expo-tracking-transparency` is still linked (Android `AD_ID`) | — | Native build change |
| B10 | Synchronous full-file persistence on every event (CORE-20) | `analytics_delivery_issue.queue_band` | Monitor. An SDK-side issue. |
| B11 | Crashes cannot be joined to behaviour (no Sentry user, ID-17) | — | Out of scope for v2 |

---

## 11. Open questions and unverified points

1. The iOS simulator path heuristic and Android emulator fingerprints ([I]): verify on one simulator, one emulator and one real device of each platform.
2. `Updates.channel` is non-null on every EAS binary from 2.2.4 [I]. Binaries before 2.2.4 cannot receive this JS anyway.
3. Whether PostHog's own mobile breakdowns read `$os_name`. Dashboards should key on `properties.$os_name` explicitly; `$os` stays null.
4. The PostHog persons-API deletion parameters (`delete_events`) and rate limits: confirm against current PostHog docs before the script's first `--apply`.
5. Whether `atlas-checkin` is deployed and its cron is active (critic §7.2).
6. Native-module presence in the exact live binaries, per the OTA safety rules.
