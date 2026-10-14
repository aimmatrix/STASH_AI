const { jest } = require('@jest/globals');

// Define React Native globals for the test environment
global.__DEV__ = true;

// AsyncStorage is now used by lib/cache/persistentCache, which is in the
// dependency chain of every cache-backed hook (useCashflowSummary,
// useCardInsights, useNetWorth, etc.). Without a global mock, any test that
// imports those hooks fails at module load. Tests that want to assert on
// AsyncStorage behaviour (e.g. __tests__/persistentCache.test.ts) override
// this with their own jest.mock and that takes precedence.
jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Language requests read the device locale. Individual locale tests override
// this deterministic device fixture; production still uses the native module.
jest.mock('expo-localization', () => ({
    getLocales: () => [{ languageCode: 'en', languageTag: 'en-GB' }],
}));
