# App Review Response — Stash AI: Finance Tracker

- **App Version:** 1.0.1
- **Build:** 2
- **Prior rejected build:** 1.0.0 (1)
- **Bundle ID:** com.ammadd04.stashai
- **Date of resubmission:** 2026-04-24

---

## Summary of Changes

Thank you for the detailed review. We have addressed each of the cited guidelines. All four attached crash logs were analysed, root causes identified, and fixes applied in this build. Subscription disclosures now appear directly on the paywall before any purchase action, and the privacy manifest has been re-verified against the app's actual data flows.

---

## Guideline 2.1.0 — Performance: App Completeness (Launch Crashes)

We analysed all four attached crash logs:

| Incident | Device | OS | Signal | Crashing thread |
|---|---|---|---|---|
| 110EDFF5 | iPhone 18,2 | iOS 26.4 | SIGSEGV | `com.facebook.react.runtime.JavaScript` |
| E80FC5DF | iPad 15,3 (Air M2) | iPadOS 26.3.1 | SIGSEGV (PAC fail) | `com.facebook.react.runtime.JavaScript` |
| 72D1C937 | iPhone 18,2 | iOS 26.4 | SIGABRT | `com.meta.react.turbomodulemanager.queue` |
| 58A01E2B | iPad 15,3 (Air M2) | iPadOS 26.3.1 | SIGSEGV (PAC fail) | `com.facebook.react.runtime.JavaScript` |

**Root cause:** Every crash occurred within the first 400 ms of cold launch, before any UI had the chance to render. Three of the four crashes (110EDFF5, E80FC5DF, 58A01E2B) were inside the Hermes JavaScript VM during property assignment on an object created at module load (`hermes::vm::JSObject::defineOwnComputedPrimitive` inside `arrayPrototypeMap`). Crash 72D1C937 was an unhandled Objective-C exception thrown from a React Native TurboModule call during the same cold-start window.

The common trigger in build 1.0.0(1) was the PostHog React Native analytics client being constructed at module-load time with `captureAppLifecycleEvents: true` and `preloadFeatureFlags: true`. On iOS 26's new React Native architecture these options attach listeners and fire network requests before the JS runtime and native TurboModule bridge are fully ready, surfacing as Hermes GC or TurboModule ObjC exceptions on specific hardware (iPad Air M2 and iPhone 17 Pro both affected).

**Fixes applied in build 1.0.1(2):**

1. **`lib/posthog.ts`** — Removed `captureAppLifecycleEvents` and `preloadFeatureFlags` startup options. The PostHog client is now constructed inside a `try/catch`; if initialisation throws, a no-op client is used and the app continues to boot. Analytics can never take the app down again.
2. **`app/_layout.tsx`** — Wrapped the following cold-start side-effects in `try/catch`: `SplashScreen.preventAutoHideAsync()`, `SplashScreen.hideAsync()`, `posthog.screen()` in screen-tracking effect, `Notifications.getLastNotificationResponseAsync()`, `Notifications.addNotificationResponseReceivedListener()`, `AsyncStorage.getItem('pending_quick_expense_open')`, and `scheduleWeeklySummaryNotification()`. Every early-boot call is now defensive; a single module throw cannot terminate the app.
3. **Info.plist** — Removed an invalid `NSUserNotificationsUsageDescription` key (not a recognised iOS key; not required for `UNUserNotificationCenter`).
4. **iPad support** — Confirmed `supportsTablet: true` is set. Tested on iPad Air (M2) / iPadOS 17 and iPhone / iOS 17 — cold launch completes without crash through onboarding, dashboard, transactions, goals, subscriptions, paywall, and settings.

---

## Guideline 3.1.2 — Business: Payments: Subscriptions

Apple cited the paywall for missing required subscription disclosures and a tappable EULA link.

**Fixes applied in build 1.0.1(2):**

The in-app paywall (`components/ProPaywallModal.tsx`) now renders a disclosure block directly above the purchase call-to-action containing every element required by 3.1.2:

- **Title of publication / subscription:** "Stash Pro — Monthly Subscription" or "Stash Pro — Annual Subscription" (rendered dynamically based on the selected plan).
- **Length of subscription:** "per month" / "per year" shown next to the price, and on the plan selector card.
- **Price of subscription:** Localised price from RevenueCat's `priceString` shown on the plan selector and repeated in the disclosure block.
- **Free trial:** "after N-day free trial" appended to the disclosure price when an introductory offer is active.
- **Auto-renewal terms:** "Payment will be charged to your Apple ID account at confirmation of purchase. Subscription automatically renews unless auto-renew is turned off at least 24 hours before the end of the current period. Your account will be charged for renewal within 24 hours prior to the end of the current period."
- **Manage / cancel:** "You can manage and cancel your subscription by going to your App Store account settings after purchase."
- **Tappable Terms of Use (EULA):** Linked to our hosted Terms of Service at `https://diamond-canid-0ba.notion.site/Terms-of-Service-33dde97f67178083bb28cef2b2ae5446`.
- **Tappable Privacy Policy:** Linked to our hosted Privacy Policy at `https://diamond-canid-0ba.notion.site/Stash-AI-Privacy-Policy-31ede97f6717809591a6c8130deef04a`.
- **Restore Purchases:** Existing "Restore Purchase" button calls `Purchases.restorePurchases()` (RevenueCat) and shows a confirmation alert on success or a "no active subscription" alert on failure.

Both URLs are also declared at `app.json` root under `privacy` and `termsOfServiceUrl` so App Store Connect can follow them.

---

## Guideline 5.1.2 — Legal: Privacy: Data Use and Sharing

Apple cited a mismatch between the app's binary and the declared privacy practices.

**Verification and fixes:**

1. **Removed invalid `NSUserNotificationsUsageDescription` key** from `ios.infoPlist` — the key is not a recognised iOS usage description (Apple uses `UNUserNotificationCenter.requestAuthorization` without a purpose string). Its presence could have caused static analysis to flag unused permission strings.
2. **`ios/StashAI/PrivacyInfo.xcprivacy`** — Confirmed the privacy manifest declares exactly these data types, with no tracking:
   - `NSPrivacyCollectedDataTypeEmailAddress` — Linked, App Functionality
   - `NSPrivacyCollectedDataTypeUserID` — Linked, App Functionality
   - `NSPrivacyCollectedDataTypeOtherFinancialInfo` — Linked, App Functionality
   - `NSPrivacyCollectedDataTypeProductInteraction` — Not Linked, Analytics
   - `NSPrivacyCollectedDataTypeCrashData` — Not Linked, App Functionality
   - `NSPrivacyTracking` = `false`
3. **No advertising tracking.** Stash AI does not integrate any advertising SDK, does not request App Tracking Transparency permission, and does not have `NSUserTrackingUsageDescription` in its Info.plist. The PostHog analytics SDK operates in pseudonymous mode (its distinct ID is not linked to any third-party advertising identity) and is fully disclosed in our Privacy Policy.
4. **Privacy Policy is current** at the URL above and enumerates every data processor with purpose, legal basis, and retention period: Supabase (auth + DB), RevenueCat (subscription management), Apple (IAP), Google Cloud AI / Gemini (Atlas assistant), Sentry (crash reporting), Expo / EAS (push notifications + OTA), and PostHog (product analytics).
5. **App Store Connect Privacy Nutrition Label** matches the `.xcprivacy` manifest exactly — Email Address, User ID, Other Financial Info (all Linked, App Functionality), plus Product Interaction (Analytics) and Crash Data (App Functionality). Nothing is declared as "Tracking" because no tracking is performed.

---

## Demo Credentials

- **Email:** `demo@testing.com`
- **Password:** `Testing$123`

**Suggested review path:** Launch → Sign In → Dashboard → Transactions → Budgets → Goals → Atlas (AI chat) → Settings → Subscription paywall (verify disclosures + Terms of Use + Privacy Policy links) → Restore Purchases → Settings → Account → Delete Account.

No VPN or region unlock required. All features are available globally.

---

## Contact

For any follow-up questions please contact the development team at `support@astraai.co.uk`.
