/** @type {import('@bacons/apple-targets').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'StashWidget',
  // AppIntentConfiguration (per-widget metric picker) needs iOS 17; the app's
  // own minimum stays lower — extensions may require a newer OS than the app.
  deploymentTarget: '17.0',
  colors: {
    $accent: '#10B981',
    $widgetBackground: '#111827',
  },
  // App Group is mirrored automatically from app.json's
  // ios.entitlements['com.apple.security.application-groups'].
});
