// Metro config — enables inline requires.
//
// Without this, every module in a screen's import graph is evaluated eagerly the
// first time that screen's module is loaded. The tab screens here are large
// (index.tsx ~3.9k lines, profile.tsx ~3.1k lines) and pull in heavy leaves
// (BankImportScreen, export/share sheets, Skia, Lottie), so the first tap on a
// tab paid for the whole graph up front on the JS thread.
//
// `inlineRequires` rewrites top-level imports into lazy requires at first use,
// so a module is only evaluated when something actually reads from it. This
// moves most of that cost off the tab-switch frame.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

// Inject matching debug IDs so uploaded OTA maps can resolve device stacks.
const config = getSentryExpoConfig(__dirname);

config.transformer.getTransformOptions = async () => ({
    transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
    },
});

// Every JSX element in the app is created through NativeWind's runtime. Point that
// import at lib/theme so colour themes can recolour the app in one place. It calls
// straight through to NativeWind's runtime; the default theme adds one null check.
const path = require('path');
const JSX_RUNTIME_OVERRIDES = {
    'react-native-css-interop/jsx-runtime': path.join(__dirname, 'lib/theme/jsxRuntime.js'),
    'react-native-css-interop/jsx-dev-runtime': path.join(__dirname, 'lib/theme/jsxDevRuntime.js'),
};
// Files that keep their own colours opt out with a pragma, because Metro caches
// resolutions per folder and can't tell two files in one folder apart here:
//   /** @jsxImportSource stash-keep-colours */
const KEEP_COLOURS_RUNTIME = {
    'stash-keep-colours/jsx-runtime': require.resolve('react-native-css-interop/dist/runtime/jsx-runtime'),
    'stash-keep-colours/jsx-dev-runtime': require.resolve('react-native-css-interop/dist/runtime/jsx-dev-runtime'),
};
const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
    const override = JSX_RUNTIME_OVERRIDES[moduleName];
    // Packages have their colours translated by the app code that passes them in.
    if (override && !context.originModulePath.includes('/node_modules/')) {
        return { type: 'sourceFile', filePath: override };
    }
    const keep = KEEP_COLOURS_RUNTIME[moduleName];
    if (keep) return { type: 'sourceFile', filePath: keep };
    return (resolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
