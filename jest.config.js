/** @type {import('jest').Config} */
module.exports = {
  preset: './jest.preset.js',
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.ts', '**/__tests__/**/*.test.tsx'],
  // Ignore git worktrees under .claude/worktrees — they hold full source + test
  // copies that jest would otherwise discover and run as stale duplicates (the
  // phantom "extra failing tests") and that trigger haste-map name collisions.
  // testPathIgnorePatterns overrides jest's default, so keep /node_modules/ too.
  testPathIgnorePatterns: ['/node_modules/', '/.claude/worktrees/'],
  modulePathIgnorePatterns: ['/.claude/worktrees/'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg)',
  ],
  // Babel rewrites lucide named imports to default imports of the per-icon
  // files (which export ONLY default). Mapping those back to the package index
  // (named exports / per-test named mocks) hands React a module object as an
  // element type — so map them to a default-export mock component instead.
  moduleNameMapper: {
    '^lucide-react-native/dist/esm/icons/.+$': '<rootDir>/__mocks__/lucideIconMock.js',
  },
  collectCoverageFrom: [
    'lib/**/*.{ts,tsx}',
    'hooks/**/*.{ts,tsx}',
    'context/**/*.{ts,tsx}',
    '!**/__tests__/**',
  ],
  // Start at 0 so coverage reporting can land without blocking CI; raise over time.
  coverageThreshold: {
    global: { branches: 0, functions: 0, lines: 0, statements: 0 },
  },
};
