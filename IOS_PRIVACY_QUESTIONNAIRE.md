# iOS App Privacy Questionnaire — Source of Truth

Last verified: 2026-05-20
Owner: founder / submission lead
Use when filling **App Store Connect → App Privacy → Edit data types**.

This document maps every piece of data the Stash AI binary actually collects
(or causes a third party to collect) to the answers required by Apple's App
Privacy questionnaire. It is derived from the code, not the marketing copy.

If you change an SDK, an edge function, or a data-collection code path, update
this file in the same PR. The PrivacyInfo.xcprivacy manifest in
`ios/StashAI/PrivacyInfo.xcprivacy` must match.

---

## 1. Headline answer — Tracking

**Does this app use data for tracking?** → **NO.**

Apple's definition of "tracking" is linking user/device data from this app
with data from other companies' apps, websites, or offline properties for
advertising/measurement, or sharing user data with data brokers. Stash AI
does none of these:

- No ad SDKs are linked (no Meta, Google Ads, AppLovin, MMP, etc.)
- `NSUserTrackingUsageDescription` is **not** present in Info.plist
- `App Tracking Transparency` permission is **never** requested
- PostHog is configured for first-party product analytics only (no third-party
  ad identity stitching). `lib/posthog.ts` does not enable session recording,
  surveys, or experiments that would expand collection.
- `PrivacyInfo.xcprivacy` declares `NSPrivacyTracking = false` ✅

No category below should be marked "Used for Tracking" in App Store Connect.

---

## 2. Data types collected (declare YES)

For every row below, answer **Yes, we collect this data**, **Linked to the
user**, **Not used for tracking**, and select the listed purposes.

### 2.1 Contact Info → Email Address ✅
- **Linked to user:** Yes
- **Used for tracking:** No
- **Purposes:** App Functionality, Analytics
- **Why we collect it:** Account creation, login, password reset, transactional
  email. Also sent to PostHog as a `$set` identify property.
- **Code path:**
  - `context/AuthContext.tsx:208` — `posthog.identify(authUser.id, { $set: { email: authUser.email ?? '' } })`
  - Supabase Auth stores the email on `auth.users` and mirrors to
    `public.profiles.email` for app-level joins.

### 2.2 Contact Info → Name ✅
- **Linked to user:** Yes
- **Used for tracking:** No
- **Purposes:** App Functionality, Product Personalization
- **Why we collect it:** Personalises the dashboard greeting ("Hi, {first_name}"),
  appears in shared-goal invites and friend search.
- **Code path:** `profiles.full_name`, `profiles.nickname`, `profiles.username`.
  Display logic in `lib/userDisplay.ts::resolveDisplayName`.
- **Note:** Sign in with Apple may relay an alias email + a one-time name; we
  store whatever the user typed during onboarding (not the Apple relay name
  unless they accept it).

### 2.3 Financial Info → Other Financial Info ✅
- **Linked to user:** Yes
- **Used for tracking:** No
- **Purposes:** App Functionality, Product Personalization
- **Why we collect it:** The app is a personal-finance tracker. Without this,
  there is no app.
- **What is included:**
  - Manual entries: transactions, categories, budgets, savings pots, goals,
    payday/income, recurring payments and subscriptions
  - Bank/credit-card data via **TrueLayer** (Open Banking, PSD2 AIS):
    institution + account/card identifiers, balances, agreed overdraft,
    credit limits, transaction history, statement balances, statement dates,
    minimum payment, payment due dates, APR, card network
  - Daily balance snapshots (for net-worth trend lines)
- **What is NOT included:** card PAN, CVV, online-banking credentials, bank
  account numbers/sort codes (we never see them — TrueLayer's OAuth flow runs
  in the user's bank app/site).
- **Code path:**
  - `supabase/functions/truelayer-callback/index.ts`,
    `supabase/functions/truelayer-sync/index.ts`,
    `lib/banking/trueLayer.ts`
  - `lib/importBillingSchedule.ts`, `app/(tabs)/index.tsx`, `app/credit-card/*`

### 2.4 User Content → Photos or Videos ✅
- **Linked to user:** Yes
- **Used for tracking:** No
- **Purposes:** App Functionality
- **Why we collect it:** Optional profile avatar.
- **Code path:** `components/AvatarPicker.tsx` (expo-image-picker) →
  Supabase Storage bucket `avatars/`. NSPhotoLibraryUsageDescription and
  NSCameraUsageDescription strings are declared in `app.json`.

### 2.5 User Content → Audio Data ✅
- **Linked to user:** Yes
- **Used for tracking:** No
- **Purposes:** App Functionality
- **Why we collect it:** Voice input for Atlas (the AI assistant) when the
  user explicitly taps the mic button. Audio is streamed to OpenAI Whisper
  via the `whisper-stt` edge function and discarded after transcription.
- **Code path:** `lib/voice/whisper.ts`,
  `supabase/functions/whisper-stt/index.ts`. NSMicrophoneUsageDescription
  string is declared in Info.plist.

### 2.6 User Content → Other User Content ✅
- **Linked to user:** Yes
- **Used for tracking:** No
- **Purposes:** App Functionality, Product Personalization
- **Why we collect it:** Free-text fields the user types in: Atlas/Solon
  chat messages, group-goal chat messages, transaction notes, goal names,
  pot names, invite-share messages. These are sent to:
  - Supabase Postgres (storage)
  - Google Gemini via `gemini-proxy` for AI responses (Atlas/Solon chat,
    monthly audit, subscription audit, bank-statement analysis)
- **Code path:** `lib/gemini_v2.ts`, `supabase/functions/gemini-proxy/index.ts`,
  `app/assistant/[id].tsx`, `app/goal-chat/[id].tsx`.
- **Note:** Google's Gemini API does not train on data sent through the
  paid API tier (confirmed in our subprocessor agreement). The Privacy Policy
  states this verbatim.

### 2.7 Identifiers → User ID ✅
- **Linked to user:** Yes
- **Used for tracking:** No
- **Purposes:** App Functionality, Analytics
- **Why we collect it:** Required for auth, RLS, and analytics distinct-id.
- **Code path:**
  - Supabase auth UUID (`auth.uid()`) — every RLS policy keys off it
  - `posthog.identify(userId, ...)` in `context/AuthContext.tsx:208`
  - `Purchases.configure({ apiKey, appUserID: userId })` in
    `lib/subscription.ts:100` (RevenueCat)
  - Edge functions forward it to Gemini/Stripe/TrueLayer requests as the
    authenticated principal

### 2.8 Identifiers → Device ID ✅
- **Linked to user:** Yes
- **Used for tracking:** No
- **Purposes:** App Functionality
- **Why we collect it:** Push-notification delivery (Expo push token →
  forwarded to APNs).
- **Code path:** `lib/notificationService.ts:82` —
  `Notifications.getExpoPushTokenAsync(...)`. Stored in
  `public.push_tokens` keyed by user.

### 2.9 Purchases → Purchase History ✅
- **Linked to user:** Yes
- **Used for tracking:** No
- **Purposes:** App Functionality, Analytics
- **Why we collect it:** Subscription entitlement management. RevenueCat
  receives the Apple IAP transaction record and exposes it as a
  CustomerInfo object; entitlement state is mirrored to
  `public.profiles.is_pro` + `public.subscriptions` for server-side
  feature gating.
- **Code path:** `lib/subscription.ts`,
  `supabase/functions/revenuecat-webhook/index.ts`. PostHog also captures
  `subscription_started` / `subscription_cancelled` / `free_trial_started`
  events (`lib/analytics.ts:86-89`).

### 2.10 Usage Data → Product Interaction ✅
- **Linked to user:** Yes (PostHog is identified, see 2.7)
- **Used for tracking:** No
- **Purposes:** Analytics, Product Personalization
- **Why we collect it:** First-party product analytics — measuring funnel
  completion, retention, feature adoption.
- **What is included:**
  - Screen views via `posthog.screen(pathname, ...)` in `app/_layout.tsx:527`
  - Touch autocapture on elements with `testID` (props captured: testID only —
    see `autocapture` config in `app/_layout.tsx:642-646`)
  - Explicit events in `lib/analytics.ts`: `sign_up`, `sign_in`, `sign_out`,
    `onboarding_started`, `onboarding_step_completed`, `onboarding_completed`,
    `transaction_logged`, `pot_created`, `pot_deposited`, `pot_withdrawn`,
    `goal_created`, `goal_invite_shared`, `subscription_detected`,
    `atlas_chat_opened`, `atlas_message_sent`, `atlas_limit_reached`,
    `paywall_viewed`, `subscription_started`, `subscription_cancelled`,
    `free_trial_started`, `dashboard_viewed`, `budget_viewed`, `audit_viewed`,
    `smart_import_started`, `smart_import_completed`, `uk_tax_card_hidden`

### 2.11 Diagnostics → Crash Data ✅
- **Linked to user:** **No** (intentional)
- **Used for tracking:** No
- **Purposes:** App Functionality
- **Why we collect it:** Identify and fix crashes in production.
- **Code path:** `app/_layout.tsx:186` — `Sentry.init({...})`,
  `components/ErrorBoundary.tsx:26` — `Sentry.captureException(...)`.
- **Why "Not Linked":** We never call `Sentry.setUser(...)` in this codebase
  (confirmed by grep). Sentry's default PII (`sendDefaultPii`) is off in the
  SDK version we use (`@sentry/react-native ~7.2.0`). Stack traces include
  device model, OS version, app version, build, and the JS error itself —
  none of which identify the user.

### 2.12 Diagnostics → Performance Data ✅
- **Linked to user:** No
- **Used for tracking:** No
- **Purposes:** App Functionality
- **Why we collect it:** Sentry traces (`tracesSampleRate: 0.2`) sample 20% of
  transactions in production for latency / regression detection.
- **Code path:** `app/_layout.tsx:188`.

---

## 3. Data types you must NOT declare (currently not collected)

If you ever add one of these, this doc and `PrivacyInfo.xcprivacy` must be
updated **before** the next App Store submission.

| Category | Why we don't declare |
|---|---|
| Contact Info → Phone Number | We don't ask for one. |
| Contact Info → Physical Address | We don't ask for one. |
| Health & Fitness | None collected. |
| **Financial Info → Payment Info** | Card numbers / bank account numbers are processed by Apple IAP. RevenueCat receives only a transaction receipt — no card PAN. |
| **Financial Info → Credit Info** | We never query credit-bureau data. Credit *card* balances and limits surfaced via TrueLayer are covered under §2.3 *Other Financial Info* — Apple's "Credit Info" category is reserved for credit score / credit reporting agency data. |
| Location → Precise / Coarse | `expo-location` is not installed (confirmed by grep). |
| Sensitive Info | Face ID / Touch ID uses Apple's LocalAuthentication framework on-device; biometric templates never leave the Secure Enclave. |
| Contacts | We don't read device contacts. Friend search is by in-app username only. |
| User Content → Emails or Text Messages | We don't read messages. |
| User Content → Customer Support | Support is via email (mailto). No in-app ticketing collects content. |
| User Content → Gameplay Content | N/A. |
| Browsing History | None. |
| Search History | The in-app friend-search query is ephemeral (not stored, not sent to analytics). |
| Identifiers → Advertising Data / IDFA | Not requested. |
| Surroundings | None. |
| Body | None. |
| Other Data | None. |

---

## 4. Third-party SDK accountability matrix

This is the lens Apple expects you to use when filling the questionnaire — for
each SDK that leaves the device, what does it actually receive?

| SDK / Service | Collects | Linked? | Tracking? | App Privacy rows it lands on |
|---|---|---|---|---|
| **Supabase** (Auth, Postgres, Edge, Storage) | Everything: email, name, financial data, transactions, push token, chat content, avatars | Linked | No | §2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8 |
| **TrueLayer** (Open Banking AIS + PIS) | Bank/credit-card balances, transactions, statement info, payment due dates. No credentials. | Linked (via Stash user → TrueLayer link record) | No | §2.3 |
| **RevenueCat** | Stash user ID (appUserID), purchase events, entitlement state | Linked | No | §2.7, 2.9 |
| **Apple IAP** | Apple ID transaction record. Processes payment. We don't receive PAN. | Linked (Apple-side) | No | §2.9 (payment is Apple's, not ours) |
| **Google Gemini API** (via `gemini-proxy` edge function) | Anonymised budget / cashflow / category aggregates + Atlas/Solon chat messages + uploaded bank-statement PDFs/CSVs | Linked at request time (auth context), but Gemini receives no user ID — only prompt text | No | §2.3, 2.6 |
| **OpenAI Whisper** (via `whisper-stt` edge function) | Audio bytes when the user taps the mic | Not linked (only the audio + budget cap counter) | No | §2.5 |
| **PostHog** | Distinct ID = Supabase user UUID, email (as `$set` prop), event payloads listed in §2.10, screen names, autocapture touches with testID only | Linked | No | §2.1, 2.7, 2.10 |
| **Sentry** | Stack traces, device model, OS, app/build version, breadcrumbs | **Not** linked (no `setUser`) | No | §2.11, 2.12 |
| **Expo Push (APNs proxy)** | Expo push token, notification payload | Linked | No | §2.8 |
| **Apple Sign in with Apple** | Apple relay email, one-time full name | Linked | No | §2.1, 2.2 |
| **Google OAuth** | Google email, name, profile photo URL | Linked | No | §2.1, 2.2 |

---

## 5. Mismatches reconciled on 2026-05-20

### 5.1 ✅ Privacy manifest now declared in `app.json` (source of truth)

The `/ios` directory is gitignored — Expo regenerates it on `expo prebuild`.
Editing `ios/StashAI/PrivacyInfo.xcprivacy` directly was therefore not
durable. The 12 collected data types now live in
`app.json` → `expo.ios.privacyManifests.NSPrivacyCollectedDataTypes`.
Expo SDK 54's `withPrivacyInfo` config plugin merges these into the
generated `.xcprivacy` file on every prebuild (`plutil -lint` confirmed).

**To change the declared data types, edit `app.json` only**, not the
generated file under `ios/`.

### 5.2 ✅ Subprocessors list now includes OpenAI / Whisper

`LEGAL_SUBPROCESSORS.md` (row added 2026-05-20) discloses the
`whisper-stt` edge function path. `PRIVACY_POLICY.md` §1 (Device
Permissions → Microphone), §4 (subprocessor table) and §5 (AI products)
now mention OpenAI/Whisper explicitly.

### 5.3 🟡 App Store Connect questionnaire still needs to be re-edited

The previous 5.1.2 response (`APP_REVIEW_RESPONSE.md:71-75`) listed 5 data
types. The truthful set is 12 (see §2). Open App Store Connect → Apps →
Stash AI → App Privacy → Edit and add the 7 types that were not declared
last time: **Name**, **Photos/Videos**, **Audio Data**, **Other User
Content**, **Device ID**, **Purchase History**, and **Performance Data**.
The manifest now matches what should be declared, so the questionnaire
edits should mirror it row-for-row.

### 5.4 🟢 PrivacyInfo.xcprivacy required-reason APIs are correctly declared

`NSPrivacyAccessedAPICategoryFileTimestamp` (C617.1, 0A2A.1, 3B52.1),
`NSPrivacyAccessedAPICategoryUserDefaults` (CA92.1),
`NSPrivacyAccessedAPICategoryDiskSpace` (E174.1, 85F4.1),
`NSPrivacyAccessedAPICategorySystemBootTime` (35F9.1) — these match the
Expo / React Native / RevenueCat / Sentry pod declarations. No change needed.

---

## 6. How to fill the App Store Connect form

1. Sign in to App Store Connect → Apps → Stash AI → **App Privacy**.
2. Under **Data Types**, click **Edit**.
3. For each row in §2, tick **Yes, we collect this data**.
4. On each detail page, set **Linked**, **Tracking**, and **Purposes** exactly
   as listed in §2 (the "Why we collect it" lines map to the purpose chips).
5. Confirm the final summary screen reads: *12 data types, all linked except
   Crash Data and Performance Data, no data used for tracking*.
6. Save & publish.

Apple takes 30–60 seconds to reflect the new label on the App Store listing.
Re-check the listing page once the publish completes.

---

## 7. Re-verification cadence

Any of the following events invalidates this document until it is re-checked:

- A new third-party SDK is added or removed.
- A new event is added to `lib/analytics.ts`.
- A new edge function is added under `supabase/functions/` that processes
  user data with a third party.
- A new permission usage string is added to `app.json` or Info.plist.
- The `posthog-react-native` major version changes (autocapture defaults may
  change).
- The `@sentry/react-native` major version changes (PII defaults may change).
- TrueLayer scopes are widened (e.g. adding `accounts.write`, `payments.read`).

Set a reminder on every major release: re-run §4 grep checks before submission.
