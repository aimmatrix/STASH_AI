# AppsFlyer — install attribution (iOS)

Built 2026-09-03, live from iOS build **120**. Dev key and App Store id live on the
EAS `production` environment (`APPSFLYER_DEV_KEY`, `APPSFLYER_APP_ID`) — never in git.

## What it is for

One question that neither PostHog nor RevenueCat can answer: **which ad or referral
link produced this install, and did that install go on to convert.**

Everything else keeps its existing owner:

| Question | Source of truth |
| --- | --- |
| What did users do in the app? | PostHog |
| How much revenue / how many payers? | RevenueCat |
| Where did this install come from? | AppsFlyer |

AppsFlyer is **not** a second product-analytics warehouse. Five events mirror to it,
plus purchases. Resist adding more without a channel that needs it.

## Files

| File | Role |
| --- | --- |
| `lib/appsflyer.ts` | SDK lifecycle, ATT prompt, event queue. Every export no-ops when unconfigured. |
| `lib/appsflyerEvents.ts` | The PostHog → AppsFlyer event map. Add channel events here, nowhere else. |
| `lib/analytics.ts` | `track()` mirrors mapped events; `identifyUser()` sets the customer user id; `subscriptionStarted` sends revenue. |
| `app/_layout.tsx` | Calls `initAppsFlyer()` once, after the splash. |
| `app.json` / `app.config.js` | ATT string, privacy manifest, plugins, `extra` keys. |

## What gets sent

| PostHog event | AppsFlyer event | Why it's worth a channel's attention |
| --- | --- | --- |
| `sign_up` | `af_complete_registration` | The primary post-install conversion. |
| `onboarding_completed` | `af_tutorial_completion` | Set up far enough to be worth something. |
| `activated` | `af_achievement_unlocked` | First real money action — the event to optimise acquisition against, not raw installs. |
| `paywall_viewed` | `af_content_view` | Denominator for channel-level conversion rate. |
| `free_trial_started` | `af_start_trial` | Trial start; revenue follows later. |
| `subscription_started` | `af_subscribe` | Carries `af_revenue` + `af_currency` — see below. |

**Revenue is the one asymmetry.** PostHog is deliberately price-free (RevenueCat is the
revenue source of truth), so `af_subscribe` is sent explicitly from
`Analytics.subscriptionStarted` rather than through the map — ROAS has nowhere else to
get the number from. `analyticsPrivacy.test.ts` and `appsflyerEvents.test.ts` both guard
that the price reaches AppsFlyer and *only* AppsFlyer.

## Startup order (do not rearrange)

SDK 7 dropped `timeToWaitForATTUserAuthorization` in favour of manual startup:

```
init() → ATT prompt → registerSessionReadyListener(() => start())
```

`start()` is what sends the install/session, so ATT must be answered *before* it or the
first session goes up without the IDFA even for users who allowed it. Init fires after
the splash, not at module load: an ATT alert stacked on the splash reads as spam and
converts badly. Events fired before `start()` are queued (bounded at 50) and flushed.

## Gotchas

- **`react-native-appsflyer@7` requires the New Architecture** — its entry *throws at
  import* on old arch. This app has `newArchEnabled: true`. Anything without it must
  pin `^6`.
- **Native module — needs a rebuild.** An OTA update cannot add it. Every build before
  120 ships with attribution inert.
- **`markSignUpOnce()` bypasses `track()`** (it calls `posthog.capture` directly), so it
  carries its own `mirrorToAppsFlyer('sign_up')` call. Anything else that captures
  directly needs the same.
- **Guarded requires, not imports.** `lib/appsflyer.ts` pulls in `expo-constants` and the
  native module inside functions. A top-level `expo-constants` import breaks jest suites
  that don't mock it, and a top-level native import crashes binaries built before the
  module existed.
- **The app now declares tracking.** `NSPrivacyTracking` is `true` with
  `appsflyer.com` / `appsflyersdk.com` as tracking domains, and Device ID is marked
  `Tracking: true`. App Store Connect privacy answers must match.

## Dashboard side (not in this repo)

1. App Store id `6760971684` set on the AppsFlyer app.
2. Map the `af_*` events above to each ad network's optimisation events.
3. OneLink is **not** wired — deep links still run through `lib/inviteLinks.ts`. If paid
   campaigns ever need deferred deep linking, that is a separate piece of work.
