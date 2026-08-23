// app.config.js — extends app.json with runtime environment variable support.
// Use Constants.expoConfig?.extra?.posthogProjectToken in code (not process.env directly)
// so that the values are embedded at build time and available on device.

const appJson = require('./app.json');

module.exports = {
  ...appJson.expo,
  plugins: [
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
    ['expo-build-properties', { ios: { deploymentTarget: '16.4' } }],
  ],
  extra: {
    ...appJson.expo.extra,
    posthogProjectToken: process.env.POSTHOG_PROJECT_TOKEN,
    posthogHost: process.env.POSTHOG_HOST,
    // Feature flags. Each entry can be flipped here and pushed via `eas update`
    // — no App Store resubmit required. Read via lib/featureFlags.ts.
    featureFlags: {
      // Bank linking gates the TrueLayer Connect-a-bank flow. Keep `false`
      // until TL has approved the AISP production application (otherwise
      // users see TL's "Testing mode active — do not enter credentials"
      // banner). Manual bank/card entry stays available regardless.
      bankLinking: false,
      // Summer Challenge client (docs/SUMMER_CHALLENGE_SPEC.md). OFF until
      // the season launches; flipping this ON is half the launch switch —
      // the server's summer_config.active row is the other half. Dev builds
      // force it on via isSummerChallengeEnabled().
      summerChallenge: false,
    },
  },
};
