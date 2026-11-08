// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*", "supabase/functions/**", "stash-assistant/**", "app.config.js", "constants/i18n/bulkStrings.ts"],
    rules: {
      // Not relevant for React Native — <Text> renders strings directly, not HTML
      "react/no-unescaped-entities": "off",
      // Stylistic preference — not runtime-affecting
      "react/display-name": "off",
    },
  },
  {
    // scripts/ are plain CommonJS Node tools, not bundled app code.
    files: ["scripts/**/*.js"],
    languageOptions: {
      sourceType: "commonjs",
      globals: { __dirname: "readonly", __filename: "readonly" },
    },
  }
]);
