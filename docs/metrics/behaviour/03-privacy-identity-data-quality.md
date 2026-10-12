# 03 · Privacy, identity and data quality

Stash AI behaviour intelligence handoff, document 3. Written 2026-10-11 for Ammad.

**Status (updated 12 Oct).** The measurement changes in this document are implemented in the worktree
`STASH_AI-behaviour-intel`, branch `feat/behaviour-intelligence-2026-10` (base f1dcad5b), and tested locally only
(type check 0 errors, full jest green). Nothing is committed, deployed or published as an OTA. Nothing live has been
changed: no PostHog setting or dashboard, no Supabase row, migration or edge function. Every new event, property or
check below is **prepared in this branch; it collects data only after an OTA or build reaches users**. On 12 Oct the
PostHog personal API key in the local `.env` was rejected (403), so the live checks in section 10 (H1–H3) and the
HogQL in the deletion script have not been run against PostHog; they need a new key.

This is not legal advice. It does not claim that Stash complies with any law. Section 12 lists what a lawyer should
look at.

---

## How to read this

| Label | Meaning |
|---|---|
| [OBS] | Observed: a live number, or a fact checked in the code or SDK at the cited line |
| [SELF] | Self-reported by a user (only the feedback prompt, which ships switched off) |
| [HYP] | Hypothesis: inferred, not yet checked on a device or in live data |

- Live numbers are read-only queries run on 2026-10-11: PostHog HogQL (EU project 156279) and Supabase SQL.
  PostHog numbers exclude persons flagged `is_internal` unless stated. Supabase "real" accounts exclude internal and
  anonymous accounts.
- Code references are `path:line` at the base commit `f1dcad5b`. The branch may move lines; find them again by the
  quoted code.
- Three kinds of absence are never mixed:
  - **missing data**: the code never sends it;
  - **no observed use**: the code can send it, but nobody did;
  - **feature unavailable**: no code path can produce it.

---

## Summary: five things that matter

1. **PostHog holds some values our own rule forbids.** Counted live: exact money amounts (`goal_reserve_notice`
   carried exact per-day amounts on 11 of 11 events in 30 days), record ids inside tap data and precise GeoIP
   location [OBS, PostHog HogQL 2026-10-11]. The code can also send goal invite codes, merchant names and survey free
   text, but how many stored events carry them has not been counted. The branch fixes the known client-side leaks.
   It cannot remove what is already stored.
2. **Deleting an account leaves the PostHog person and all its events.** The privacy policy promises removal from
   active systems within 30 days (`PRIVACY_POLICY.md:195`). A guarded deletion script is prepared; only you run it.
3. **There is no analytics opt-out, and analytics starts before any notice.** Whether to add one is your decision,
   with legal advice.
4. **About half of all app events come from internal devices.** 8 internal persons sent 21,878 app events in 30 days;
   203 non-internal app persons sent 21,713 [OBS, PostHog HogQL 2026-10-11]. Dev, simulator and App Review traffic
   cannot be filtered today. The branch adds `app_environment` and `$is_emulator` to every event.
5. **Delivery is usually quick but not guaranteed.** The median delay is about 5 seconds, with a tail of up to about
   16 days. HTTP errors drop whole batches silently. The branch adds a once-per-process `analytics_delivery_issue`
   event and changes no SDK numbers.

---

## 1. Where data goes, and why

| Destination | Purpose | Person identifier |
|---|---|---|
| PostHog, EU cloud, project 156279 | Product analytics | Raw Supabase user uuid after sign-in; a device id before |
| Sentry | Crash reporting | None (no user id is set) |
| Supabase | Account-level truth for value metrics | Supabase user id (service-role reads only) |
| RevenueCat | Billing truth (payers, MRR) | Supabase user uuid as `appUserID` |

No other analytics or advertising SDK is in `package.json`. AppsFlyer has been removed. The ATT library is still
linked (section 5) [OBS, identity audit §4].

### PostHog receives

- **App events** from `posthog-react-native` 4.41.1: custom events, `$screen`, `$autocapture` taps, lifecycle events
  (`Application Opened`, `Installed`, `Updated`, `Became Active`, `Backgrounded`) and `$identify` / `$set` [OBS].
  Session replay and PostHog error tracking are off, and the app reads no PostHog feature flags [OBS, identity
  audit §1.1].
- **Person properties:** states, enums and timestamps only. They are `first_seen_at`, `income_mode`, `market`,
  `is_internal`, `acquisition_*`, `notification_state`, `activated_at`, `activation_action`, `signed_up_at` and
  `signup_method`. None is an amount, merchant or email [OBS, identity audit §1.7].
- **Device context:** `$app_version`, `$app_build`, `$locale`, `$timezone` and screen size. There is no OS or device
  model today: this is missing data, because `expo-device` is not installed [OBS].
- **GeoIP:** PostHog adds country, city, postcode and latitude/longitude from the IP address (section 6).
- **Server events:**
  - `revenuecat-webhook` sends billing events. They include `price` and `currency` by documented design
    (`supabase/functions/_shared/revenueCatAnalytics.ts:6-10`).
  - `atlas-checkin` sends `checkin_pushed`, which today carries a raw merchant key
    (`supabase/functions/atlas-checkin/index.ts:726-730`). Whether this function runs in production is unknown. The
    9 Oct inventory showed no `checkin_pushed` events.
- **Ops writes:** `scripts/posthog/mark-internal.mjs` sends `$set is_internal: true` for internal accounts. It is a
  dry run unless `--apply` is passed.
- **Web Lab:** `lab_*` events come from a separate web project that is not in this repo. 72 persons and 1,774 events
  in 30 days [OBS, PostHog HogQL 2026-10-11].

The app reads its host from `POSTHOG_HOST` (`lib/posthog.ts:20-33`, `app.config.js:56`). The webhook posts to
`https://eu.posthog.com/capture/` (`supabase/functions/revenuecat-webhook/index.ts:50`). The policy says analytics
go to PostHog's EU cloud (`PRIVACY_POLICY.md:173`).

### Sentry receives

- Crash and error reports. It is on only outside dev builds (`lib/sentry.ts:223`), with `sendDefaultPii: false`
  (`:224`) and tracing off (`:221`). `Sentry.setUser` is never called, so there is no user id [OBS].
- Scrubbers redact messages, exception text, breadcrumbs and request data (`lib/sentry.ts:102-113`, `:225-237`).
  Tags, `extra` and `contexts` are not scrubbed on the normal path [OBS].
- HTTP breadcrumbs keep the URL path (query removed). Storage object paths can contain the user's uuid [OBS,
  identity audit §5].
- One tag carries raw error text: `ai_error_code` (`lib/gemini_v2.ts:233-240`). Fix C9 replaces it with a closed code.
- Native crash events probably skip the JavaScript scrubber [HYP, not checked against the Sentry project].
- Because there is no user id, crashes cannot be joined to behaviour.

### Supabase: tables and views used for analytics

| Group | Tables / views |
|---|---|
| Accounts | `auth.users`; `profiles` (`is_internal`, `acquisition_*`, `last_active_at`, `app_version`, `platform`, `logging_reminder_minutes`) |
| Money rows | `transactions` (`recorded_at` = insert time; `source`, `external_id`) |
| Canonical metrics | `analytics.*` views: service role only, usage revoked from public, anon and authenticated (`supabase/migrations/20261010152821_analytics_canonical_views.sql:35-37`) |
| Churn | `exit_surveys` (deletion rows are written without a user id, `lib/exitSurvey.ts:13-17`) |
| Billing evidence | `revenuecat_webhook_events`, `creator_subscription_events`, `store_subscription_evidence`, `recurring_payments` |
| Delivery | `push_tickets` (starts 2026-10-11), `push_tokens`, `lifecycle_messages`, `ai_calls` |
| Prepared in branch | `public.app_config` row `feedback_prompt_v1`, read-only for the app. If the row is absent, the prompt is off. You stage it by hand from `supabase/manual/feedback_prompt_v1.sql` (not a migration) |

Caution: `recurring_payments` with `source='stash_pro'` is also written for free trials, so it is not proof of a
purchase. Payer truth is RevenueCat [OBS, critic §3.4].

### RevenueCat receives

- The Supabase uuid as `appUserID` (`lib/subscription.ts:153`) and the store purchase data.
- On iOS, the Apple AdServices attribution token (`lib/subscription.ts:166-168`).
- No subscriber attributes such as email [OBS].
- RevenueCat sends webhooks to `revenuecat-webhook`. The webhook writes the ledger and forwards events to PostHog.
- Profile sign-out does not call RevenueCat `logOut` (backlog B11).

---

## 2. What we never send, and how that is enforced

### The list

These must never go into an event or a person property. Today some still do (section 3); the branch enforces the
list for devices that get the OTA:

- exact money amounts. Bands plus `currency_iso` are sent instead.
- merchant, payee or counterparty names.
- free text: notes, descriptions, survey detail, chat text, AI-extracted queries, transcripts, OCR text.
- names, usernames, emails, phone numbers, addresses, postcodes.
- invite, referral, join and offer codes.
- passwords, tokens, IBANs, account numbers, sort codes, card numbers, CVVs.
- expense and receipt dates. Only day buckets (`log_delay`, `source_date_delay`) are sent.
- database row ids in new events. Only client-made ids (`journey_id`, `prompt_id`, `qk`) are sent.
- raw error messages. A closed `error_code` list is sent instead.
- route parameter values (only the keys) and deep-link URLs on `Application *` events.
- `testID` values in tap data. Only `ph-label` is sent.

This list covers what the app and our server code send. PostHog's own GeoIP still adds city, postcode and
latitude/longitude from the IP address until you change that setting (section 6).

Deliberate exceptions:
- The user's own uuid is the PostHog id. It is sent raw, not hashed.
- `checkin_id` and `request_id` are kept as pseudonymous join keys.
- Public creator codes are sent after a confirmed redeem: `creator_code_redeemed.code` and `acquisition_ref`.
- `name` is kept on `credit_health_resource_tapped` and `debt_resource_tapped`, which carry static resource names.
- Server billing events carry `price` and `currency`.

### Today [OBS]

- Each builder enforces privacy by hand. There is no allowlist and no generic filter.
- 153 of 253 builders pass the caller's object straight through (core audit §1.2).
- The privacy test checks exact shapes for 12 builders only (ID-11).
- The only global filter strips URLs from `Application *` events.

### After this branch (prepared)

1. **New canonical events: strict allowlist.** `validateCanonical` drops unknown keys and bad values and records any
   missing required key. A jest `afterEach` fails a test whenever a `canonical_*` violation was recorded.
2. **About 300 legacy events: sanitiser.** The legacy names are a frozen list. `sanitizeProps` applies these rules:
   - drops reserved keys and an exact list of forbidden keys (`merchant`, `note`, `detail`, `query`, `email`, `name`,
     `invite_code`, `amount`, `balance`, …);
   - drops money-word keys with numeric values, unless the key ends `_band`, `_bucket`, `_pct` or `_count`;
   - drops contact or credential keys with non-boolean values, and any `_hash` key with a string value;
   - drops nested objects, keeps arrays of up to 20 plain values, and drops non-finite numbers;
   - replaces a whole string with `[redacted]` if it contains an email, a URL, a run of 8 or more digits or a JWT;
     UUIDs pass;
   - truncates strings to 120 characters;
   - on an internal error, sends `{}`, so it fails closed.
   Each edit is counted in a `policy_edits` property.
3. **Unknown event names** are still sent, sanitised and flagged as violations.
4. **`before_send` backstop.** It runs on every non-`$` event, including the raw `activated` and `sign_up` captures.
   It drops forbidden keys and nested objects. If it fails internally, it drops the event (fail closed).
5. **Guard tests.** `__tests__/analyticsForbiddenKeys.test.ts` does two things:
   - **Static scan:** it reads every `track('…', {…})`, `emit(` and `Analytics.*` literal in the code.
   - **Runtime poison:** it feeds two values to every builder, a PII-shaped string and the innocent free text
     `'Tesco Express Leeds birthday'`, and checks the output before sanitising.
   One builder is skipped today; the test caps skips at 10.
6. **Autocapture:** `propsToCapture: ['ph-label']` (branch `lib/posthogAutocapture.ts:13`). A test asserts that a
   `testID` never reaches `$elements`.
7. **Live check:** the Measurement health chart H3 flags keys outside the catalogue (and removed keys coming back),
   numbers on keys not typed as integers, and non-UUID strings over 40 characters, on schema-2 events only
   (section 10).
8. **Query test:** every property that a dashboard or scorecard query reads must be in `catalogue.json` or the frozen
   legacy key list.

Analytics never throws on a user path. Violations are recorded, never raised.

---

## 3. Privacy fixes in this branch

All client fixes are prepared in this branch and take effect only on devices that receive the OTA. Devices that never
update keep sending the old shapes.

| # | Event | Today [OBS] | After (prepared) |
|---|---|---|---|
| C1 | `goal_reserve_notice` | Exact `reserved_per_day`, `required_per_day` | Bands + `currency_iso`; `days_left` unchanged |
| C2 | `goal_invite_shared` | Raw `invite_code` (lets anyone join the goal) | No properties |
| C3 | `product_discovery_view` | `query` from the user's chat | `query_source` code + `count` |
| C4 | Deletion and cancel surveys | Free-text `detail` under the user's id | `has_detail` true/false |
| C5 | `bnpl_marked` | Typed `provider` | `has_provider` |
| C6 | `checkin_opened`, `checkin_advised` | Merchant name; exact saving | Merchant removed; band + `currency_iso` |
| C7 | `selfclaim_finalized` | Exact unclaimed amounts | Bands + `currency_iso` |
| C8 | Push, check-in, referral, offer failures | Raw error text | `error_code` (+ `error_status`) |
| C9 | Sentry tag `ai_error_code` | Raw message | Closed code |
| C10 | `$autocapture` | `testID` (record ids; another user's id in the hidden family screen) | `ph-label` only |
| C11 | `paywall_viewed` | `route` with a weaker normaliser | `route_pattern` via the screen normaliser |
| C12 | `scan_subscription_*` | `merchant_hash` (reversible) | Removed |
| C13 | `transaction_logged` | Any `category` string a caller passes | Clamped to the app's category list, else `Other` |
| C14 | `checkin_pushed` (server) | Raw merchant key | Removed. **Prepared, not deployed** |
| C15 | Deleted accounts in PostHog | Kept indefinitely | Owner-run deletion script (section 7) |

Live evidence of the leaks [OBS, PostHog HogQL 2026-10-11]:
- `goal_reserve_notice` sent exact non-integer amounts on 11 of 11 events in 30 days (all persons).
- `merchant_hash` was present on 3 scan-subscription events in 30 days (all persons).
- 5 tap chains carried a uuid in 30 days (non-internal).
- Not measured yet: how many survey events carry `detail` and how many `checkin_opened` events carry `merchant`.

### What stays in PostHog: your decision

No client change can reach data that is already stored. That covers any invite codes, merchant names, exact amounts,
survey free text and testIDs with record ids already sent, and precise GeoIP location. Of these, only exact amounts,
uuids in tap data, `merchant_hash` and GeoIP keys have been counted live; the rest are known from the code, not
counted. It also covers raw ids in screen names from app bundles older than 29 September. For example, over 90 days, `/goals/<uuid>` appears on 107 `$screen` events (27
distinct values, 15 persons, 65 of the events internal). `previous_screen` carried a raw uuid on 123 events in 30
days, the last on 7 October [OBS, PostHog HogQL 2026-10-11, all persons]. Binaries 2.3.1 and later already send
`:id` instead.

You can leave this data in place, or delete it through person deletion or a PostHog data-management request.
The platform design (§4.4) notes that PostHog has no simple per-property delete; confirm the options with PostHog
before choosing.

---

## 4. Identity lifecycle

A PostHog **person** is not an account. Every install becomes a person shortly after first launch, and merges into the
account's person when the user signs in.

Live picture [OBS, PostHog HogQL 2026-10-11, non-internal, 30 days]:
- 203 app persons. 131 (65%) never identified, 45 were identified from their first event and 27 were identified
  later.
- 104 persons with `Application Installed`. 86 (83%) never identified; the other 18 did. The 27 app persons
  identified after earlier anonymous events show that the anonymous-to-signed-in merge works.
- PostHog holds 501 persons in total. 49 have an `is_internal` value, 19 of them `true`.
- Supabase holds 268 real, 18 internal and 26 anonymous accounts. 25 of the anonymous accounts were created in the
  last 30 days, and they wrote 0 transactions [OBS, Supabase SQL 2026-10-11].

### Each moment, today and after this branch

**1. First launch (anonymous).**
- Today: the device gets an id. Events stay personless until install attribution sets person properties, about 3.8 s
  in. Taps bypass that flag [OBS, core audit §0.10, live §H].
- After: no change. Charts label these persons "anonymous_unlabelled".

**2. Anonymous onboarding session (the spend scan).**
- Today: it is never identified. The device id is kept when the session ends, so earlier events merge at sign-up
  (`context/AuthContext.tsx:268`, `:462-474`) [OBS].
- After: no change. This behaviour is correct and tested.

**3. Sign-in and every token refresh.**
- Today: identify runs on every session event, including the hourly refresh, which adds a `$set` and a flag reload.
  `first_seen_at` has two meanings: account creation, or "now" [OBS].
- After: identify runs only when PostHog's current id differs from the user's. `first_seen_at` means the account's
  `created_at` only. `income_mode` is set only while PostHog's id is still that user's.

**4. Email sign-up in onboarding.**
- Today: `sign_up` almost never fires for this path (missing data). It fires only if the confirmation link is
  opened within 60 s of creating the account. In 30 days the DB has 12 real sign-ups (6 Apple, 5 Google, 1 email).
  PostHog has 13 non-internal `sign_up` events (8 Apple, 5 Google, 0 email) [OBS, Supabase SQL and PostHog HogQL,
  2026-10-11].
- After: `sign_up` fires after a successful email `signUp()`, at submit, before the email is confirmed (the same
  meaning the standalone sign-up screen already uses). Counts rise because missing data appears, not because the
  meaning changed. The DB stays the truth for sign-up counts.

**5. Sign-out from Profile (the path most users take).**
- Today:
  - No `sign_out` event: 2 events from 2 persons in 90 days, against 58 `sign_in` from 54 [OBS, PostHog HogQL
    2026-10-11].
  - `AsyncStorage.clear()` also wipes unsynced offline expenses (backlog B1).
  - The PostHog reset happens through the `SIGNED_OUT` handler. Exception: if sign-out fails (for example offline),
    local storage is already cleared but there is no `SIGNED_OUT` and no reset (backlog B10).
- After (the order the code sends; branch lines `app/(tabs)/profile.tsx:423-432`):
  1. `sign_out` with `surface: profile` and `clears_local_data: true`, sent first.
  2. `offline_queue_discarded`, only if expenses were waiting (or the read failed). Its two queue reads start on the
     line before the clear and are never awaited, so the event follows once they return.
  3. When the server sign-out produces `SIGNED_OUT`: open expense journeys end with `exit_via: sign_out`, then
     `identity_reset{cause: user_sign_out}`, then the reset itself (branch `context/AuthContext.tsx:83-107`).
     `identity_reset` is sent only when PostHog held a signed-in person.
  - The final design (§G.1) lists `offline_queue_discarded` before `sign_out`; the code sends `sign_out` first.
  - What is cleared, the order and the alerts are unchanged. If the server sign-out fails, there is no `SIGNED_OUT`
    and so no `identity_reset` (backlog B10).

**6. Expired session or server sign-out.**
- Today: reset with no event.
- After: `identity_reset{cause: server_or_expired}` first.

**7. Account switch with no sign-out (A to B).**
- Today: no reset. PostHog treats A's id as B's "anonymous" id. The two are probably not merged, but events in the
  gap carry over [HYP].
- After: reset with `cause: account_switch`, but only when all of these hold:
  - the previous session was a real user;
  - the new user differs;
  - PostHog's id is still the previous user's.
  Tests cover these cases, among others:
  - A, sign-out, B: one reset.
  - A, sign-out, anonymous, B: one reset.
  - A, a brief null session, A: no reset.
  - Anonymous to real: no reset.

**8. Account deletion.**
- Today: the survey (intent) fires before the server call. Then `delete-user` runs, local storage is cleared and
  PostHog is reset. There is no outcome event.
- After: `account_deletion_result` (`deleted`, `failed` or `unconfirmed_timeout`) fires before local cleanup, then
  `offline_queue_discarded{reason: account_delete}` if unsynced expenses were waiting, then
  `identity_reset{cause: account_deleted}`. A `failed` deletion runs no cleanup.

**9. Reinstall.**
- Today: a new anonymous id, and `Application Installed` fires again.
- After: no change. A reinstall can be detected only for users who sign in again. No keychain identifier is added,
  for privacy.

**10. Shared device.**
- Today: A signs out, PostHog resets, the device gets a new anonymous id, and B's sign-in merges from there. That is
  correct.
- Caveat: a server-side sign-out does not clear AsyncStorage. A second account on that device then never fires
  `activated` and inherits the device's install attribution [OBS, ID-08].
- After: no change.

Related: `activated` is "first value moment on this install since the last local clear", not once per person. In 90
days, 3 non-internal persons fired it twice [OBS, PostHog HogQL 2026-10-11]. Per person, use the `$set_once`
property `activated_at` instead.

### SDK queue ownership facts [OBS, SDK source]

- The SDK keeps its event queue in a file, `.posthog-rn.json`, in the app's documents folder. It is not in
  AsyncStorage.
- The queue survives restarts, `posthog.reset()` and `AsyncStorage.clear()`. It does not survive a reinstall.
- `reset()` clears everything except the queue, the installed build and version, and the device id.
- Each event's `uuid`, `timestamp` and `distinct_id` are fixed when it is queued. `sent_at` is added when it is
  sent.
- The queue holds at most 1,000 events. When it is full, the oldest event is dropped.

**What this means:**
1. **Attribution stays right.** Events A queued still land on A, even if they are sent after B signs in.
2. **Offline events keep their real time.** The branch computes local time (`local_hour`, `local_dow`,
   `utc_offset_min`) from the same queued timestamp, so a late event still shows the hour it happened.
3. **Deletion race.** Events still queued on a phone can re-create a deleted person. That is why deletion waits 7
   days and re-runs weekly, and is not done inside `delete-user`.
4. **Opt-out trap.** The SDK's `optOut()` stops new events, but already-queued ones still send, and `reset()` clears
   the opt-out flag. Any future switch must empty the queue, store the choice outside AsyncStorage, and re-apply it
   after every reset.
5. **Two different queues.** Sign-out never removes queued analytics. It does remove the app's own unsynced expenses
   (B1).
6. **Shared device.** The queue file sits in the app sandbox. Under the branch rules it holds no sensitive content.
   Events queued by an older bundle can still hold today's leaks until they are sent.
7. **Expense journey store** (`analytics:expense_journeys_v1`, in AsyncStorage). It holds no amounts, names or
   expense dates. Open journeys are closed before every reset.
   - A journey recovered at the next launch is sent only if PostHog's current id equals the signed-in user. It
     retries up to three times, 2 seconds apart; otherwise the journey is dropped.
   - Journeys older than 7 days are discarded unsent.

---

## 5. Preferences and opt-out

### Today [OBS]

- There is no analytics control. The Profile footer has only the Privacy and Terms links
  (`app/(tabs)/profile.tsx:843-861`). This is a feature unavailable: no code path exists.
- The client is built when the app loads, so lifecycle events and taps start before any notice.
- `optOut()` and `optIn()` are never called.
- The nearest basis in the policy is "Legitimate Interests — for crash reporting and app improvement"
  (`PRIVACY_POLICY.md:110`). Product analytics is not a listed purpose in section 2 (`PRIVACY_POLICY.md:90-100`).
  Users exercise rights by email.

### This branch

- No opt-out ships in v1. It is your decision, with legal review.
- One rule is recorded: when an opt-out ships, its `before_send` gate must fail closed.

### If you approve one: the recommended design (platform design §8; no code for it in this branch)

- Add a Profile → Privacy switch, "Share app usage analytics", with one line of explanation. The design suggests "on"
  by default; the default itself is a legal question.
- When the user switches it off:
  1. call `optOut()`;
  2. empty the queue;
  3. store the choice in SecureStore, which `AsyncStorage.clear()` does not wipe;
  4. drop events in `before_send` while it is set;
  5. re-apply it after every reset.
- When off, the feedback prompt is suppressed. Sentry is unchanged.
- Open question: should server billing events respect it? That would need a `profiles` column, which means a
  migration.

### Feedback prompt [SELF]

- Prepared in this branch and **off by default**. It is never shown while the config row is absent.
- Answers are fixed codes; there is no free text.
- After three "Not now" taps, the prompt stops permanently, and "Reset tips" cannot turn it back on.

### ATT is not analytics consent

- Stash shows no ATT prompt: `requestTrackingPermissionsAsync` is never called. The plugin was removed in 2.2.7 and
  AppsFlyer in Oct 2026 (`app.config.js:49-51`) [OBS].
- But `expo-tracking-transparency` is still a dependency (`package.json:70`) and, with no autolinking exclude, is
  linked into both builds [OBS]:
  - On iOS, the module imports AdSupport and exposes a function that reads the advertising id. It reads it only if
    JavaScript calls that function, and no app code imports the package.
  - On Android, it pulls in `play-services-ads-identifier`, which probably adds the `AD_ID` permission [HYP, not
    confirmed: there is no prebuilt Android folder].
- The iOS privacy manifest still declares user id, device id, purchase history and product interaction as "tracking"
  for third-party advertising (`app.json:99-136`), while `NSPrivacyTracking` is `false` (`app.json:44`). These entries
  were added for AppsFlyer. They contradict the policy line "does not run advertising" (`PRIVACY_POLICY.md:207`)
  [OBS].
- ATT covers tracking across other companies' apps with the advertising id. Not needing ATT does not answer whether
  product analytics needs a notice, consent or a way to object under UK rules. The identity audit notes that UK PECR
  and the 2025 analytics exemption both expect at least a simple way to object [HYP]. That is for a lawyer, not a
  conclusion.

---

## 6. GeoIP

- **Today [OBS]:**
  - GeoIP is on (the SDK passes `disableGeoip ?? false`).
  - City, postcode and latitude/longitude keys appear on app events (PostHog HogQL key list, 2026-10-11).
  - It is not disclosed. The policy's "What we collect" section lists no IP, device or location data
    (`PRIVACY_POLICY.md:51-89`), and the iOS manifest declares no location.
- **Country is used.** Two scorecards and the email cohort script read `$geoip_country_code`
  (`scripts/ops/scorecard/acquisition_first_opens.hogql:36`, `funnel_prelogin.hogql:19`,
  `scripts/email/build-cohort.mjs:167`).
- **Recommended (your action, a live PostHog setting):**
  - Add an ingestion property filter that drops `$geoip_city_name`, `$geoip_postal_code`, `$geoip_latitude` and
    `$geoip_longitude`, plus their `$initial_*` person copies. Keep the country.
  - Update `PRIVACY_POLICY.md` to match.
- **Fallback via OTA:** set `disableGeoip: true` in `lib/posthog.ts`. Country-based queries would then switch to
  `market_device` or the locale region.
- This branch does not change GeoIP. Precise location already stored stays there unless it is deleted.

---

## 7. Retention and deletion

### Today [OBS]

- The PostHog project's data-retention setting has not been checked: unknown.
- `delete-user` removes storage files, database rows and the auth user. It makes no call to PostHog, RevenueCat or
  Sentry.
- PostHog keeps the person, every event and any survey free text. That does not match the policy's 30-day promise
  (`PRIVACY_POLICY.md:195`).
- The RevenueCat customer for a deleted uuid probably remains [HYP].
- Sentry has no user id set, so its events cannot be looked up or deleted per user. HTTP breadcrumb paths can still
  contain a user's uuid (section 1).
- The database keeps no record that an account was deleted. DB denominators therefore drop deleted accounts while
  PostHog keeps them, so the two systems cannot reconcile, and DB retention and activation probably look better than
  they are [HYP, critic §3.3].
- Live, 90 days [OBS, Supabase SQL and PostHog HogQL, 2026-10-11]:
  - Supabase `exit_surveys`: 27 `account_delete` rows, none with a user id.
  - PostHog `account_deletion_survey`: 24 events from 23 non-internal persons.
  - For comparison: 52 real sign-ups in the DB.
  - The survey fires before the server call, so these are attempts, not confirmed deletions. How many completed is
    unknown: only the `delete-user` logs could tell (missing data).

### Prepared in this branch

- `account_deletion_result` records the outcome. It collects data only after an OTA reaches users.
- `scripts/posthog/delete-deleted-persons.mjs` is the person-deletion script; its rules live in
  `scripts/posthog/deletePersonsLib.cjs`. It has never been run.

### Safety rules of the deletion script

- **Dry run by default.** `--apply` must come with `--max=N`.
- **A person is a candidate only if all of these hold:**
  - its id is a uuid used for `$identify`, the person has `first_seen_at`, and there is no matching `auth.users` row;
  - there is positive evidence of deletion: `account_deletion_result{outcome: deleted}` or `account_deletion_survey`;
  - the person is not `is_internal`;
  - its last event is at least 7 days old.
- Everyone else goes on a manual-review list.
- **The script stops if any of these hold:**
  - the `auth.users` count is below 0.9 times the previous run's count, or the `auth.users` read did not finish
    cleanly;
  - `--apply` is used before a dry run has stored a previous `auth.users` count;
  - there are more than 10 candidates, or more than `--max`;
  - candidates exceed 2% of identified persons.
- It uses a separate key, `POSTHOG_DELETE_API_KEY`, which the read-only scripts never load.
- Before deleting, it writes an aggregate-only snapshot: counts by reason, OS and tenure band, with no ids. That way
  churn-by-deletion is not lost.
- Run it weekly, to catch events that were still queued on phones.

### Your steps

1. Create the delete key with person-write scope. The script's reads also need a working
   `POSTHOG_PERSONAL_API_KEY`, and the local one was rejected (403) on 12 Oct.
2. Confirm PostHog's persons-API parameters before the first `--apply`, including whether events are deleted with the
   person.
3. Run a dry run weekly, then `--apply --max=N`.

It is not inside `delete-user` for two reasons: that would put a broad API key in an edge-function secret, and events
still queued on the device would re-create the person.

---

## 8. Delivery reliability

### SDK settings [OBS, `lib/posthog.ts:20-33`, all equal to the SDK defaults]

| Setting | Value |
|---|---|
| Send after | 20 events, or 10 s |
| Batch size | 100 |
| Queue maximum | 1,000 events, persisted in the SDK file |
| Request timeout | 10 s |
| Retries | 3, fixed 3 s apart (4 attempts, no backoff) |
| Extra sends | On every app state change |

### What happens when [OBS, SDK source]

- **Offline or a network error:** the batch is kept and sent later, including after a restart.
- **An HTTP error after retries** (any 4xx or 5xx, including 429): the batch of up to 100 is **dropped permanently
  and silently**. A 413 halves the batch and retries.
- **Queue full:** the oldest event is dropped silently.
- **Possible duplicates:** a request that the server accepted but that timed out may be resent with the same uuids.
  PostHog removes uuid duplicates only eventually [HYP].
- **Missing token or host:** a native build can ship without them (`scripts/check-env.js:69-83`).
  - No token: analytics are silently off.
  - No host: the SDK defaults to the US host, but the project is in the EU. The likely result is silent loss of
    every event [HYP].
  - The branch sets the EU host as a code default (`https://eu.i.posthog.com`). You should confirm the ingest host.
    The build gate is backlog B13.
- **Fallback crash:** if the PostHog client fails to build, today's no-op fallback crashes the provider. A fix is
  prepared in the branch.
- **Server sends:**
  - `revenuecat-webhook` has a 3 s timeout. A failure is only a warning: never retried, never recorded.
  - `atlas-checkin` has no timeout and no uuid. A 5 s timeout and a fixed uuid are prepared, not deployed.
- **Missing data:** there is no counter for dropped batches or overflow today, so past losses cannot be measured.

### How late events arrive [OBS, PostHog HogQL 2026-10-11, non-internal, 30 days]

The delay is ingestion time minus event time.

| Kind | Events | Median | 90th pct | 99th pct | Over 1 day |
|---|---|---|---|---|---|
| Taps | 12,026 | 6 s | 10 s | 11 s | 0 |
| Custom events | 4,403 | 5 s | 10 s | 81 s | 20 |
| Lifecycle | 2,417 | 1 s | 10 s | about 5.7 days | 52 |
| Screens | 2,380 | 5 s | 10 s | about 2.2 days | 25 |
| Web Lab | 1,774 | 3 s | 4 s | 4 s | 0 |

- The longest delay is about 16 days. Time spent in the phone's queue for custom events: median 4 s, 90th percentile
  10 s, and 2.8% over an hour.
- Effect: the last day or week reads about 1% low until people next open the app. Lifecycle and screen metrics have
  the heaviest tail.
- Reading rule: treat PostHog week W−1 as provisional, and re-read W−2 as final.

### Prepared in this branch

- **`analytics_delivery_issue`:** fires at most once per app process, at the first move to the background after any
  HTTP drop, queue overflow, shed tap or policy failure. It carries count bands for each, plus network errors and
  the queue length.
- **Tap backpressure:** taps are dropped once the queue holds 600 or more events, so expense events are not the
  "oldest" ones lost. Taps were 51% of non-internal events in 30 days.
- **No SDK numbers change.** Revisit if delivery issues show HTTP drops on more than 0.5% of weekly active devices.
- **Analytics never blocks the app.** Calls are fire-and-forget, never throw and are never awaited on a user path.
  Tests inject failures and check that saves are unchanged.

---

## 9. Internal, test, review and dev traffic; anonymous users

Internal devices sent about 50% of app events in 30 days, and about 47% in 90 days [OBS, PostHog HogQL 2026-10-11].
Any unfiltered chart is half owner and QA traffic.

### Internal staff and QA

- **Supabase:** `profiles.is_internal` is set by a trigger from email patterns plus manual seeds; clients cannot set
  it. 18 internal accounts [OBS].
- **PostHog:** the app stamps person `is_internal` after sign-in, and `mark-internal.mjs` backfills it. 19 persons
  are flagged `true` [OBS].
- **Gap:** a device before sign-in, or after a sign-out reset, is a new unflagged person. Dashboards remove only
  `is_internal = 'true'`, so these persons stay in.
- **Branch:** health chart H2 splits persons and events by population (internal / signed_in /
  anonymous_unlabelled), and coverage chart H1 counts signed-in persons only. The other v2 charts drop internal
  persons. Legacy tiles keep their old queries (C5 is only labelled LEGACY).

### Dev builds, Metro and simulators

- **Today:**
  - There is no marker at all (missing data).
  - The local `.env` holds the production token, so dev clients probably write into project 156279 [HYP: Expo loads
    `.env`].
  - Sentry already re-labels simulator events. Its code comment records that 66 of 74 "production" Sentry events in
    the 14 days to 10 Oct were the developer's simulator (`lib/sentry.ts:71-76`).
- **Branch:**
  - Every event gets `app_environment` (development, preview, production or unknown) and `$is_emulator`.
  - Canonical charts require production and not-emulator.
  - H1 and H2 count a missing value as "pre_v2". Legacy tiles do not filter on it at all.
  - The emulator check is a heuristic [HYP]: test it on one phone and one simulator per platform.
  - Older events cannot be separated and are labelled as such.
- **Your step:** add `app_environment = production AND $is_emulator != true` to PostHog's test-account filter.

### App Review and Play pre-launch devices

- **Today:** no marker.
- **Live [OBS, PostHog HogQL 2026-10-11]:**
  - Android 2.3.2 build 20 (Play alpha only): 7 persons, all US, 0 identified.
  - Android 2.2.6 build 15: 9 persons, all US, 0 identified.
  - Builds 17–21 each add 6–8 mostly-US anonymous persons.
  - In 30 days, 5 of 59 US app persons identified, against 30 of 70 in GB.
- These are probably review and pre-launch devices [HYP]. They fall into anonymous_unlabelled.
- **Your step:** flag the App Review demo account as internal: `mark-internal.mjs` dry run, then `--apply`.

### Web Lab

- `$lib = web`, `lab_*` events: 72 persons in 30 days, and none can identify (feature unavailable on web).
- The old active-user denominator counted them (275 persons instead of 203), so percentages read about 26% low
  [OBS].
- **Branch:** the v2 charts filter `$lib = 'posthog-react-native'`. Legacy tiles still count Lab visitors (C4 is only
  labelled LEGACY).

### Server events

- They have no `$lib`: 5 events from 2 non-internal persons in 30 days [OBS].
- Since webhook v60 (deployed 2026-10-10 16:30 UTC) they carry `source` and `environment`, so sandbox and production
  can be split. Older server events lack both and are recognisable only by the missing `$lib` and their properties.
- **Branch:** client purchase events gain `source: client`, `environment` (sandbox or production), `is_trial`,
  `period_type` and `store`.

### Anonymous users: kept, labelled, never deleted

- **PostHog:** an anonymous_unlabelled row is shown beside signed_in, never silently dropped.
- **Supabase:** the 26 anonymous auth users are reported separately. They stay out of real-account denominators and
  are visible in `analytics.anonymous_sessions`.

---

## 10. Data-quality checks

### Measurement health dashboard (prepared; 3 charts)

`scripts/posthog/setup.mjs` takes exactly one mode: `--dry-run` (the plan; no key, no network), `--verify` (read-only:
runs every HogQL tile once), `--report` (read-only) or `--apply` (writes dashboards and insights). Only
`--apply --project-filters` changes the project's test-account filter, and then only to merge `is_internal`. Run
`--dry-run`, then `--verify`, then `--apply`. The 12 Oct `--verify` got 403 on all 41 tiles because the personal API
key was rejected, so H1–H3 and the journey tiles are not yet validated live; that needs a new key.

- **H1 Coverage.** The share of signed-in weekly active persons sending `analytics_schema >= 2`, per OS and per
  `ota_update_id`. For old bundles without an OS, build numbers stand in: 100 or more is iOS, otherwise Android
  [HYP: the ranges do not overlap today]. The dashboard is not built yet; until an OTA ships it would read 0%.
- **H2 Population and environment.** Persons and events by population × `app_environment` × `$is_emulator`; persons
  with `analytics_delivery_issue`; people with a durable expense journey.
- **H3 Privacy guard.** Generated from the catalogue. It flags keys outside the allowlist, numbers on keys not typed
  as integers, and non-UUID strings over 40 characters. Any row is an incident. It reads schema-2 production events
  only, so it is empty until the OTA and says nothing about old bundles.

### Schema cutover rule

- Canonical charts include only persons who send `analytics_schema >= 2`. Bundles without it count as schema 1.
- The headline switches in the first complete local week in which 80% or more of signed-in weekly active persons send
  it. This is computed **separately for iOS and Android**, because OTAs are per runtime.
- A platform that plateaus is shown as a "legacy-only population" row.
- Legacy and v2 series are never chained. Legacy events retire only by your decision, at least 90 days after
  cutover.

### Reconciliation (after cutover)

- Compare, for the same week and as side-by-side totals with no row-level join:
  - PostHog people with a server-confirmed expense journey;
  - DB accounts with expense tasks.
- Today's legacy comparison, 30 days [OBS, 2026-10-11]: PostHog 22 events from 6 persons (typed, voice and Atlas logs
  with a surface) against DB 43 logged-spend rows from 8 accounts. Events are about half the rows.

### Known gaps today (missing data) [OBS, PostHog HogQL 2026-10-11, non-internal, 30 days]

- `$os` is null on all 21,720 app events.
- `$app_version` is the native binary, not the JS bundle, so OTA reach cannot be measured.
- New events reach only newer bundles. `screen_time` reached 1 of 85 persons on the 2.2.6 binary and 39 of 42 on
  2.3.1.
- `market_device` is missing on 10,377 of 21,720 events (older JS).
- Historic double fires: 16 persons fired email `sign_up` twice within 3 s in July and August (90 days).

### Other checks

- `policy_edits` on an event means the sanitiser changed something.
- The query-property test (section 2, item 8).
- The release-device QA checklist (before any OTA, on an internal phone, using PostHog Live events):

| Check | Expected |
|---|---|
| `$os_name`, `$os_version`, `$is_emulator` | Present; `false` on a phone, `true` on a simulator |
| `ota_update_id`, `app_environment`, `analytics_schema` | Published id, `production`, `2` |
| `local_hour`, `utc_offset_min` | Match the phone clock; 60 in BST, 0 after 25 Oct |
| `elements_chain` | No `attr__testID` |
| Lifecycle events | Still arrive with `$app_version` |
| `goal_reserve_notice` | Bands and `currency_iso` only |
| Profile sign-out with 1 queued and 1 parked expense | `sign_out{surface: profile}`, then `offline_queue_discarded{pending_band: '1', parked_band: '1', read_ok: true}`, then `identity_reset{cause: user_sign_out}` |
| Feedback prompt | Not shown while the config row is absent |

---

## 11. Absence types in this area

| Type | Items |
|---|---|
| Missing data | `sign_out` from Profile; `sign_up` for onboarding email; OS, emulator flag, OTA id and build environment on events; counts of dropped batches; deletion outcomes, and how many deletions completed |
| No observed use | None confirmed in this area. `checkin_pushed` is undetermined: no events, and the code cannot show whether the feature is off or the key is missing |
| Feature unavailable | Analytics opt-out; PostHog person deletion (no process yet); identity on web Lab; filtering of simulator traffic today |

---

## 12. Your decisions and items for legal review

### Your actions (from the final design, section G)

1. Choose GeoIP: either the ingestion filter or `disableGeoip`, plus a policy update.
2. Historic sensitive values in PostHog: leave them or delete them.
3. Deploy the prepared `atlas-checkin` change, after confirming the function and cron are live.
4. Person deletion: create the key, confirm the API parameters, run a weekly dry run, then `--apply --max=N`.
5. Decide on an analytics opt-out with legal review, including whether billing events respect it.
6. Fix the legal documents (list below).
7. Flag the App Review demo account as internal.
8. Add the production and not-emulator predicate to PostHog's test-account filter.
9. Confirm the EU ingest host, and decide on the B13 build gate.
10. Before any OTA, follow `docs/deploy/ota-safety.md`:
    - confirm `expo-updates`, `expo-file-system/legacy` and `expo-crypto` are in the live 2.3.x iOS and Android
      binaries;
    - run `npm run test:release`;
    - check the served-manifest ancestry;
    - use `npm run ota:prepare` and `npm run ota:publish` only;
    - run the release-device QA above.
11. Issue a new PostHog personal API key (the local one got 403 on 12 Oct), then run `setup.mjs --verify` before
    any `--apply`.

### For a lawyer: questions, not conclusions

1. **Basis and notice for product analytics.**
   - The policy cites legitimate interests for "crash reporting and app improvement", but product analytics is not a
     listed purpose.
   - Analytics starts before any notice and stores data on the device.
2. **An objection or opt-out control:** whether one is needed, what its default should be, and whether billing events
   must respect it.
3. **Precise GeoIP location:** stored today and not disclosed.
4. **The deletion promise against reality.**
   - PostHog keeps the person and its events.
   - A RevenueCat customer remains [HYP].
   - Historic sensitive values remain.
   - The PostHog retention setting is unknown.
5. **The subprocessor document is wrong.** It says PostHog gets a hashed id and Sentry a user id
   (`LEGAL_SUBPROCESSORS.md:24-25`). The code sends the raw uuid and no Sentry user.
6. **Tracking declarations.**
   - The iOS privacy manifest, and probably the App Store label, declare third-party advertising tracking.
   - The ATT library is still linked.
   - The Android `AD_ID` permission and the Play Data safety form need checking.
7. **Billing events with `price` and `currency` in PostHog:** a documented exception. Should it be disclosed?
8. **Exit-survey free text**, where a user typed any, is sent to PostHog under the identified user (how many events
   carry it has not been counted). That sits against the code's own promise that deletion rows point back to no one
   (`lib/exitSurvey.ts:13-17`).
9. **Web Lab consent handling:** outside this repo.
10. **Hygiene:** account ids are hard-coded in `scripts/email/build-cohort.mjs:58-71`, and owner email fragments and
    seeded ids sit in the internal-account migration and canonical views.

---

## Sources

- Audit notes (2026-10-11, read-only): `evidence/2026-10-11/identity.md`, `core.md`, `server_native.md`, `live.md`,
  `critic.md` and `dashboards.md`, plus `findings-index.md` (corrected text used where a finding was only partly
  confirmed).
- Design: `design/final_design.md` §B–D, §F.2–F.4, §G (authoritative); `design/platform.md` §4.4, §5, §6, §8 where the
  final design defers to it.
- Repo files checked directly: `lib/posthog.ts`, `lib/posthogAutocapture.ts`, `lib/sentry.ts`, `lib/exitSurvey.ts`,
  `lib/gemini_v2.ts`, `lib/subscription.ts`, `app/(tabs)/profile.tsx`, `context/AuthContext.tsx`,
  `PRIVACY_POLICY.md`, `LEGAL_SUBPROCESSORS.md`, `app.config.js`, `app.json`, `package.json`, `scripts/check-env.js`,
  `supabase/functions/revenuecat-webhook/index.ts`, `supabase/functions/_shared/revenueCatAnalytics.ts`.
- Branch files checked (final local state, 2026-10-12): `lib/analyticsPolicy.ts` (sanitiser rules),
  `lib/analyticsContext.ts` (context, backstop, reset cause), `lib/feedbackPrompt.ts`, `app/(tabs)/profile.tsx`,
  `context/AuthContext.tsx`, `scripts/posthog/setup.mjs`, `scripts/posthog/deletePersonsLib.cjs` (deletion rules),
  `supabase/functions/atlas-checkin/index.ts` and `supabase/functions/_shared/checkinAnalytics.ts` (`checkin_pushed`
  without merchant, 5 s timeout, fixed uuid). PostHog key check: `evidence/2026-10-12-v2-query-validation.md` §1.
