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
  // EXPLICIT, not relying on the README's "mirrored automatically from
  // app.json" behavior — a built .appex came out with NO entitlements that
  // way (codesign -d --entitlements showed none), and without the app-group
  // entitlement the extension's UserDefaults(suiteName:) never maps to the
  // shared container: the widget reads nil forever and renders its empty
  // state. Keep in sync with app.json ios.entitlements.
  entitlements: {
    'com.apple.security.application-groups': ['group.com.ammadd04.stashai'],
  },
});
