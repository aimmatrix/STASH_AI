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
};
