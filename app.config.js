// app.config.js — extends app.json with runtime environment variable support.
// Use Constants.expoConfig?.extra?.posthogProjectToken in code (not process.env directly)
// so that the values are embedded at build time and available on device.

const appJson = require('./app.json');

module.exports = {
  ...appJson.expo,
  plugins: [
    // MUST STAY FIRST. Expo executes platform mods in reverse registration
    // order, so the first plugin listed here has the LAST word on the
    // AndroidManifest — and this one can only add tools:replace for the
    // backup attributes once expo-secure-store has actually written them.
    // Moving it later in this array silently reverts the Android build to
    // the merge failure it exists to fix. See the plugin's own header.
    './plugins/withAndroidSecureStoreBackupRules',
    ...(appJson.expo.plugins ?? []),
    './plugins/withQuickExpenseAppIntent',
    // Generates the StashWidget WidgetKit extension target from /targets/widget
    // at prebuild (App Group mirrored from ios.entitlements in app.json).
    '@bacons/apple-targets',
    // Local Xcode 26 + RN 0.81's pinned fmt: demote consteval format checks.
    './plugins/withFmtXcodeConstevalFix',
    // iOS 16.4 minimum (decision 2026-08-23): the ExtensionStorage pod that
    // bridges JS → App Group for the home/lock-screen widget requires 16.4,
    // and CocoaPods autolinking silently DROPS pods above the app's target —
    // the bridge no-ops with zero warnings at 15.1. Widgets need iOS 17
    // anyway; sub-16.4 devices keep the shipped build, they just can't take
    // future updates.
    //
    // Android: R8 minify/obfuscate + resource shrinking in release builds.
    // Play Console flagged "DEX code optimisation" at 2% obfuscation (<25%
    // threshold, affects visibility/publishing). Native change = needs a new
    // AAB build; an OTA cannot ship it. The one hand-written keep is the Play
    // install-referrer API (RevenueCat/Expo/RN ship their own consumer rules).
    [
      'expo-build-properties',
      {
        ios: { deploymentTarget: '16.4' },
        android: {
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          extraProguardRules: [
            '-keep public class com.android.installreferrer.** { *; }',
          ].join('\n'),
        },
      },
    ],
    // No ATT prompt from 2.2.7 (BUILD_SPEC D16): the binary no longer declares
    // tracking, so the expo-tracking-transparency plugin is gone. AppsFlyer itself was
    // removed in Oct 2026 (it never reported a single install into PostHog or Supabase).
  ],
  extra: {
    ...appJson.expo.extra,
    posthogProjectToken: process.env.POSTHOG_PROJECT_TOKEN,
    posthogHost: process.env.POSTHOG_HOST,
    // Feature flags, read via lib/featureFlags.ts.
    //
    // These CAN now be flipped with `eas update` instead of an App Store
    // resubmit — expo-updates was wired up 2026-09-09 (app.json `updates` +
    // `runtimeVersion`, channels in eas.json). Three rules, or the update
    // silently reaches nobody:
    //
    //  1. OTA only reaches builds made AFTER that change — i.e. 2.2.4 and up.
    //     Everyone on 2.2.3 or earlier has no updater in their binary and will
    //     never receive one. Until 2.2.4 is in the store, a flag flip still
    //     needs a build.
    //  2. `runtimeVersion` policy is "appVersion", so an update targets
    //     whatever app.json `version` currently says. BEFORE running
    //     `eas update`, check that version matches the version actually live
    //     on the App Store — if the repo has already been bumped ahead for the
    //     next release, the update goes to a runtime nobody is running.
    //  3. Never OTA JS that needs a native module the shipped binary lacks
    //     (widgets, new SDKs…). Adding native code always needs a
    //     rebuild; an update cannot link it in.
    featureFlags: {
      openBanking: false, // hidden per PLAN Decision 3 (22 Sep 2026); restore = true AND the provider flag
      // Bank linking gates the TrueLayer Connect-a-bank flow. Keep `false`
      // until TL has approved the AISP production application (otherwise
      // users see TL's "Testing mode active — do not enter credentials"
      // banner). Manual bank/card entry stays available regardless.
      bankLinking: false,
      // Enable Banking (EEA aggregator) "Connect a bank" beta — off until
      // its integration is confirmed for production. isEnableBankingEnabled()
      // forces it on in __DEV__ regardless of this value.
      enableBanking: false,
      // Salt Edge (FCA AISP #822499) "Connect a bank" — Test-access request
      // submitted 2026-08-31, awaiting Salt Edge's approval. Same __DEV__
      // force-on as enableBanking above.
      saltEdge: false,
      // Plaid "Connect a bank" via Hosted Link (plain https URL opened with
      // expo-web-browser — no native SDK). Off until plaid-link-token /
      // plaid-exchange are deployed and Plaid production access is confirmed.
      // isPlaidEnabled() forces it on in __DEV__, same as enableBanking/saltEdge.
      plaid: false,
      // Cut-to-the-spine pass (2026-09-05). Off-thesis set hidden everywhere
      // while false — NOT forced on in dev. See lib/featureGates.ts.
      offThesisFeatures: false,
      // Second tier: split bill, pots, money personality, auto-save, get money
      // drop out of navigation only; deep links still work.
      unprovenNav: false,
      // Default new-user flow. Set STASH_SWIPE_ONBOARDING=0 to roll back
      // fresh starts to Questions; existing drafts keep their recorded variant.
      swipeOnboarding: process.env['STASH_SWIPE_ONBOARDING'] !== '0',
      // The vNext onboarding is the default for fresh installs (D18). Set
      // STASH_ONBOARDING_VNEXT=0 to roll fresh starts back to swipe at build
      // time; existing drafts keep their recorded variant either way.
      onboardingVNext: process.env['STASH_ONBOARDING_VNEXT'] !== '0',
      // Free-access pilot surfaces, 14 days (docs/implementation/stash-experience).
      // OFF unless a build sets STASH_ACCESS_PILOT=1. The server decides who
      // is a member (access_pilot_config); this only lets a bundle show the
      // start notice, banner, recap and expiry screens to them.
      // Store builds read it from the EAS production environment
      // (eas.json build.production.environment), the same place ota:prepare
      // reads, where STASH_ACCESS_PILOT=1 is set. Store build 2.3.5 (154) was
      // made before it was set, so its embedded bundle has the pilot off and
      // only the OTA, applied on a LATER cold launch, can show it. Check
      // `eas env:list --environment production` before the next store build.
      accessPilot: process.env['STASH_ACCESS_PILOT'] === '1',
      // "£700 for bills ›" under the daily safe-to-spend ring
      // (docs/design/bills-reserve-buffer/BUILD-PLAN.md). Shown when billsLine is
      // true AND the account was created on or after billsLineFrom ('YYYY-MM-DD',
      // from midnight UTC). No date = shown to nobody. New accounts only from
      // 2026-10-28; widened to EVERY account on 3 Nov 2026 (owner), hence a start
      // day before the app existed.
      billsLine: true,
      billsLineFrom: '2000-01-01',
      // Stash Bot leads sign-up (colour + name first, then it hosts each step)
      // and sleeps on Today once Pro ends. OFF unless a build sets
      // STASH_BOT_ONBOARDING=1; pair it with the free-Pro pilot (accessPilot).
      botOnboarding: process.env['STASH_BOT_ONBOARDING'] === '1',
      // Catch-up check-ins (docs/implementation/catch-up/CONTRACT.md): Home's catch-up row,
      // the sheet and the freshness line. OFF unless a build or OTA sets STASH_CATCHUP_PILOT=1.
      // Baked here, at bundle time, like botOnboarding: the migration must be applied first
      // (an unapplied table only queues work on the phone; nothing is lost).
      catchUpPilot: process.env['STASH_CATCHUP_PILOT'] === '1',
      // Money Stretch "Make it last" offer (sheet, Home row, pace-gated budget push).
      // OFF unless a build sets STASH_MONEY_STRETCH_OFFER=1; lib/featureFlags.ts
      // also forces it on in __DEV__. The next-money-date chooser is not gated.
      moneyStretchOffer: process.env['STASH_MONEY_STRETCH_OFFER'] === '1',
    },
  },
};
