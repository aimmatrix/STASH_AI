// app.config.js — extends app.json with runtime environment variable support.
// Use Constants.expoConfig?.extra?.posthogProjectToken in code (not process.env directly)
// so that the values are embedded at build time and available on device.

const appJson = require('./app.json');

module.exports = {
  ...appJson.expo,
  plugins: [
    ...(appJson.expo.plugins ?? []),
    './plugins/withQuickExpenseAppIntent',
    // Financial Connections needs the native Stripe SDK — no JS-only path
    // exists for it (unlike TrueLayer/Enable Banking's browser-redirect
    // flow). Needs a dev-client/EAS rebuild before this takes effect; an
    // OTA JS update alone will NOT add the native module to an existing build.
    // MUST be a [name, config] tuple, not a bare string — the plugin
    // destructures `merchantIdentifier` off the config object unconditionally
    // (withStripe.js's withStripeIos) and throws
    // "Cannot read properties of undefined (reading 'merchantIdentifier')"
    // during prebuild if no config object is passed at all. `{}` is correct
    // here since we don't use Apple Pay (Financial Connections doesn't need
    // it) — the plugin handles an undefined merchantIdentifier inside the
    // object fine, just not a wholly missing object.
    ['@stripe/stripe-react-native', {}],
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
    ['expo-build-properties', { ios: { deploymentTarget: '16.4' } }],
    // AppsFlyer install attribution (iOS). The plugin adds the SDK pod and the
    // AppsFlyer keys to Info.plist; the dev key itself is passed at runtime
    // from `extra` below, not baked in here. Needs a rebuild — an OTA update
    // alone cannot add the native module.
    'react-native-appsflyer',
    // ATT prompt. AppsFlyer can attribute without the IDFA (SKAdNetwork +
    // probabilistic), but paid-ad attribution is materially better with it.
    // Copy lives in ios.infoPlist.NSUserTrackingUsageDescription (app.json).
    'expo-tracking-transparency',
  ],
  extra: {
    ...appJson.expo.extra,
    posthogProjectToken: process.env.POSTHOG_PROJECT_TOKEN,
    posthogHost: process.env.POSTHOG_HOST,
    // AppsFlyer (iOS). Both must be set on the EAS `production` environment or
    // attribution silently no-ops in store builds — scripts/check-env.js scans
    // this file and will fail the build if either is missing.
    appsflyerDevKey: process.env.APPSFLYER_DEV_KEY,
    appsflyerAppId: process.env.APPSFLYER_APP_ID,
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
    //     (Stripe FC, AppsFlyer, widgets…). Adding native code always needs a
    //     rebuild; an update cannot link it in.
    featureFlags: {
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
      // Stripe Financial Connections — needs @stripe/stripe-react-native's
      // native module linked in via a rebuild before this can be true
      // anywhere. See the flag's own comment in lib/featureFlags.ts.
      stripeFc: false,
      // Plaid "Connect a bank" via Hosted Link (plain https URL opened with
      // expo-web-browser — no native SDK). Off until plaid-link-token /
      // plaid-exchange are deployed and Plaid production access is confirmed.
      // isPlaidEnabled() forces it on in __DEV__, same as enableBanking/saltEdge.
      plaid: false,
      // Summer Challenge client (docs/SUMMER_CHALLENGE_SPEC.md). OFF until
      // the season launches; flipping this ON is half the launch switch —
      // the server's summer_config.active row is the other half. Dev builds
      // force it on via isSummerChallengeEnabled().
      summerChallenge: false,
      // Cut-to-the-spine pass (2026-09-05). Off-thesis set (tax, complaints,
      // credit health, family, summer challenge, debt help) hidden everywhere
      // while false — NOT forced on in dev. See lib/featureGates.ts.
      offThesisFeatures: false,
      // Second tier: split bill, pots, money personality, auto-save, get money
      // drop out of navigation only; deep links still work.
      unprovenNav: false,
      // Back-to-school MacBook Neo giveaway (docs/GIVEAWAY_BTS_2026.md). OFF
      // until greenlit; the server's giveaway_config.active row is the other
      // half of the launch switch. Dev builds force it on via isGiveawayEnabled().
      // 2026-09-04: pulled back from the 2.2.0 launch for a rethink — the whole
      // feature stays in the tree, dark. Bringing it back = this flag true AND
      // giveaway_config.active true (both halves), plus fresh starts_at/ends_at.
      giveaway: false,
    },
  },
};
