// plugins/withSolonCallForegroundService.js
//
// Lets a Solon voice call keep the microphone alive when the user leaves the
// app on Android.
//
// Android 11+ cuts microphone access for any process that isn't in the
// foreground, so a backgrounded call goes deaf without a foreground service.
// react-native-background-actions gives us that service, and its Java side
// already knows how to request FOREGROUND_SERVICE_TYPE_MICROPHONE at runtime
// (BackgroundTaskOptions maps the "microphone" option). What it does NOT do is
// declare that type on the service in its own AndroidManifest — it ships a
// bare `<service android:name=".RNBackgroundActionsTask"/>`.
//
// On Android 14 (API 34+) that combination throws: startForeground() with a
// type the manifest never declared raises MissingForegroundServiceTypeException
// and the call dies the moment it is backgrounded. This plugin merges the
// missing attribute onto the library's service declaration so the runtime
// request is legal.
//
// Paired with the FOREGROUND_SERVICE_MICROPHONE + RECORD_AUDIO permissions in
// app.json. iOS needs none of this — UIBackgroundModes:["audio"] covers it.

const { withAndroidManifest, AndroidConfig } = require('@expo/config-plugins');

const SERVICE_NAME = 'com.asterinet.react.bgactions.RNBackgroundActionsTask';
const TOOLS_NAMESPACE = 'http://schemas.android.com/tools';

const withSolonCallForegroundService = (config) =>
    withAndroidManifest(config, (cfg) => {
        const manifest = cfg.modResults.manifest;

        // tools:node below is only understood when the namespace is declared.
        manifest.$ = manifest.$ || {};
        if (!manifest.$['xmlns:tools']) {
            manifest.$['xmlns:tools'] = TOOLS_NAMESPACE;
        }

        const application = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
        application.service = application.service || [];

        // tools:node="merge" folds these attributes onto the library's own
        // <service> node rather than declaring a second, competing one.
        // Deliberately NOT using tools:replace: if a future version of the
        // library starts declaring its own foregroundServiceType, we want the
        // manifest merger to fail loudly at build time instead of silently
        // overriding a value someone chose on purpose.
        const attributes = {
            'android:name': SERVICE_NAME,
            'android:foregroundServiceType': 'microphone',
            'tools:node': 'merge',
        };

        const existing = application.service.find(
            (service) => service?.$?.['android:name'] === SERVICE_NAME,
        );
        if (existing) {
            existing.$ = { ...existing.$, ...attributes };
        } else {
            application.service.push({ $: attributes });
        }

        return cfg;
    });

module.exports = withSolonCallForegroundService;
