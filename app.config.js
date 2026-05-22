// app.config.js — extends app.json with runtime environment variable support.
// Use Constants.expoConfig?.extra?.posthogProjectToken in code (not process.env directly)
// so that the values are embedded at build time and available on device.

const appJson = require('./app.json');

module.exports = {
  ...appJson.expo,
  plugins: [
    ...(appJson.expo.plugins ?? []),
    './plugins/withQuickExpenseAppIntent',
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
    },
  },
};
