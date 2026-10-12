const preset = require('jest-expo/jest-preset');
const setupFiles = (preset.setupFiles ?? []).filter(
  (file) => !file.includes('jest-expo/src/preset/setup.js')
);

module.exports = {
  ...preset,
  setupFiles: [
    ...setupFiles,
    require.resolve('./jest.expo.setup.js'),
    require.resolve('./jest.setup.js'),
  ],
  // The analytics catalogue gate: a test fails if it sent a canonical event
  // that broke its schema (final_design.md §B.5).
  setupFilesAfterEnv: [...(preset.setupFilesAfterEnv ?? []), require.resolve('./jest.afterEnv.js')],
};
