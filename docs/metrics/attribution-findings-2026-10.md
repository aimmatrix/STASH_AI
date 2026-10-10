# Why 0 of 147 installs and 36 sign-ups carry a source (root cause, 10 Oct 2026)

Workstream S3, task 4. Found from code and the data pack only (no PostHog, Supabase or store access).
Everything marked **unverified** needs the owner's check; those requests are in
`../stash-data-2026-10/REQUESTS.md` (the owner's data folder).

## What the data says

Since 1 Sep: `Application Installed` 147, `sign_up` 36, `Application Opened` 1,030, `signup_prompt_viewed` 79:
**0** with `utm_source`, **0** with an AppsFlyer property, **0** with a referrer. `deep_link_opened` has never
fired. No AppsFlyer-originated event or property exists in PostHog.

## Findings

### 1. Is `react-native-appsflyer` initialised? Yes, on iOS only, and only inside an iOS binary that has it.

* `lib/appsflyer.ts initAppsFlyer()` is called once, after the splash, from `app/_layout.tsx`.
* `isAppsFlyerConfigured()` is **`Platform.OS === 'ios'` and both `extra.appsflyerDevKey` and
  `extra.appsflyerAppId` set**. **Android returns false: AppsFlyer does nothing on Android at all.**
* Dev key / app id come from `app.config.js` (`process.env.APPSFLYER_DEV_KEY` / `APPSFLYER_APP_ID`). The build
  guard `scripts/check-env.js` derives required names from `process.env.X` reads in `app.config.js` and fails a
  production EAS build when one is missing; `scripts/ota-release.js` seals both names and refuses an OTA without
  them. So any production iOS build that was produced had them. `docs/appsflyer-attribution.md` says live from
  build 120. **Unverified:** the values are correct and the AppsFlyer dashboard shows installs (owner: AppsFlyer
  console, installs since 1 Sep by `af_status`).
* From 2.2.7 the binary no longer declares tracking (no ATT prompt, BUILD_SPEC D16), so AppsFlyer has no IDFA:
  attribution there is aggregate / probabilistic at best.

### 2. Is conversion data forwarded anywhere? No. It never was.

* `lib/appsflyer.ts` registered **no conversion listener**. The SDK's install-attribution callback
  (`onConversionDataSuccess`: `af_status`, `media_source`, `campaign`, `is_first_launch`) was never read.
* The data flow was one-way: `lib/analytics.ts track()` mirrors five events **to** AppsFlyer
  (`lib/appsflyerEvents.ts`). Nothing comes back. That alone explains "no AppsFlyer property in PostHog".
* `docs/appsflyer-attribution.md` states "AppsFlyer answers where did this install come from". It could, in the
  AppsFlyer dashboard only. The audit's "capture source at first open (AppsFlyer is already in `.env`)" was
  therefore a plan that was never wired.
* AppsFlyer's "Organic" status is **not** "organic install". It means no matched AppsFlyer-trackable click, which
  includes every creator link that was not a OneLink and every App Store campaign link. Treating it as organic
  would label the whole creator programme as organic.

### 3. Why `deep_link_opened` never fires. The handler is fine; nothing sends it a link.

* The handler exists and is tested: `app/_layout.tsx` `handleDeepLink` → `parseDeepLinkAttribution` →
  `Analytics.deepLinkOpened`. Added 29 Sep (`476a1244`), so it can only have reached users in a bundle shipped since then (first OTA candidates: the 5 Oct 2.3.1 OTAs; which bundle first carried it is unverified).
* A store install carries **no URL into the app**. Apple strips campaign tokens; Play keeps them in the Install
  Referrer API, which nothing read (`com.android.installreferrer` appears only in a ProGuard keep rule).
* The only links with `utm_*` are the lifecycle email CTAs
  (`supabase/functions/lifecycle-push/index.ts:58`, `_shared/emailPolicy.ts withEmailAttribution`), and they point
  at **web pages**, not the app:
  * iOS Universal Links are claimed only for `/join`, `/add-friend`, `/reset-password`, `/audit/*`
    (`marketing-site/.well-known/apple-app-site-association`). A tap on `https://stashai.co.uk/log-today?utm_…`
    opens Safari.
  * Android intent filters (`app.json`) claim only `/join`, `/add-friend`, `/reset-password`.
  * `marketing-site/log-today.html` opens `stashai://log-today` with **no utm**.
* Of the links that do open the app, none carries a utm: invite links carry `?ref=`, the money check carries a
  code.
* So 0 is the expected value, not a bug. Fixing the handler would change nothing. Making campaign links open the
  app **after** install is a link-design problem (see `docs/growth/campaign-links-2026-10.md`), and an Android
  intent-filter change would need a native build. Not done here (decision below).

### 4. What an iOS install can and cannot tell the app

An App Store campaign link (`?pt=…&ct=…`) is **invisible to the app**. Apple reports it per campaign in
App Store Connect (and withholds campaigns below its privacy threshold), never per install. The only app-visible
iOS signals are: AppsFlyer conversion data (organic vs a tagged OneLink / ad click), a code the person redeemed,
a web money-check hand-off, and a utm on a link that opens the app. Therefore **most iOS installs will honestly
read `unknown`**, and the iOS campaign read is the store export beside first opens (scorecard 1a), not a
per-person source. Rejected: copying a campaign id to the clipboard on the web and reading it on first launch
(iOS shows a paste prompt, and it is invasive).

## What changed (minimum)

| Piece | Files | OTA or native build |
|---|---|---|
| Source record: source + method + confidence, `unknown` kept; first-touch with strictly-stronger upgrade | `lib/installAttribution.ts` (pure), `lib/campaignIds.ts` | OTA |
| Capture, persist, send (PostHog event `attribution_recorded` + person props `acquisition_*`; profile sync) | `lib/installAttributionCapture.ts`, `lib/analytics.ts` | OTA |
| **Android: Play Install Referrer** via `expo-application` `getInstallReferrerAsync` (guarded `require`, 5 s timeout, once per install) | `lib/installAttributionCapture.ts` | **OTA.** `expo-application` is already linked (`lib/gemini_v2.ts`, `lib/notificationSounds.ts` require it). It contains the Play Install Referrer client. **Unverified on a device**: confirm on a release Android build with a referrer link |
| **iOS: AppsFlyer conversion data** forwarded into the record (`registerConversionListener` before `start()`) | `lib/appsflyer.ts`, `app/_layout.tsx` | **OTA**, to any iOS binary that already carries the SDK (build 120+). Binaries without it stay `unknown`. **Unverified:** that the 7.0.2 native module in the shipped binaries delivers the callback (needs one real install through a OneLink on a release build) |
| Campaign utm on deep links keeps an owner-made campaign id and `utm_medium`; feeds the record (first 7 days, never email / push / lifecycle) | `lib/deepLinkAttribution.ts`, `app/_layout.tsx` | OTA |
| Creator code, referral code, web money-check hand-off feed the record | `components/CreatorPromoCard.tsx`, `lib/referral.ts`, `app/_layout.tsx` | OTA |
| `profiles.acquisition_*` + `record_acquisition()` (own row, anonymous refused, strictly-stronger only) | `supabase/migrations/20261010152745_…` | migration file; applied to production 10 Oct |
| Backfill for older accounts (creator, referral, claimed web check) | `analytics.account_labels.source_effective` | in the views migration; applied to production 10 Oct |

**Not OTA-able (not done, needs a decision):** Android intent filters for the campaign paths (`app.json`) so
email / campaign links open the app; AppsFlyer on Android (a second dev key and a native build, plus a third-party
SDK on Android for no gain over the Play referrer); OneLink / deferred deep links (dashboard + domain work, and
whether AppsFlyer matches without IDFA is **unverified**). An AASA update (website deploy, no app release) could
make more `https://stashai.co.uk/...` paths open the app on iOS; the paths must exist as routes in the app first.

## What stays honest

* iOS organic vs creator vs App Store campaign is **not recoverable per install**. It is `unknown` unless a code,
  a hand-off, AppsFlyer or a utm says otherwise.
* Reinstalls are new PostHog persons. An OTA that adds this code reaches **existing** installs too: their first
  record is captured late. `attribution_recorded.capture_lag_days` says how late; the scorecard's install cohorts
  use first opens, not these.
* The Play referrer is only available for ~90 days after install, and only on installs from the Play Store.
* A person who signs up on a second device gets that device's record, which may differ.
