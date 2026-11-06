// Development twin of lib/theme/jsxRuntime.js.
const base = require('react-native-css-interop/dist/runtime/jsx-dev-runtime');
const { getActiveTheme, themeProps } = require('./applyTheme');

function wrap(create) {
    return function themedJsx(type, props, ...rest) {
        const theme = getActiveTheme();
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
