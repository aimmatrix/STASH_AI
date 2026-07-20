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
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.transformer.getTransformOptions = async () => ({
    transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
    },
});

module.exports = config;
