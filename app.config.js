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
  },
};
