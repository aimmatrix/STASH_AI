// The app's JSX runtime. metro.config.js points NativeWind's JSX import here, so
// every element passes through this one function and themes can recolour the app
// without touching its screens. The default theme is one null check.
const base = require('react-native-css-interop/dist/runtime/jsx-runtime');
const { getActiveTheme, themeProps } = require('./applyTheme');

function wrap(create) {
    return function themedJsx(type, props, ...rest) {
        const theme = getActiveTheme();
        // Strings are native views: the component above already translated them.
        if (theme === null || typeof type === 'string' || !props) {
            return create(type, props, ...rest);
        }
        return create(type, themeProps(theme, props), ...rest);
    };
}

module.exports = {
    ...base,
    Fragment: base.Fragment,
    jsx: wrap(base.jsx),
    jsxs: wrap(base.jsxs),
    jsxDEV: wrap(base.jsxDEV),
};
