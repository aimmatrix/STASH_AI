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
  // Babel deep-import rewrite for lucide-react-native — keep jest.mock('lucide-react-native') working.
  moduleNameMapper: {
    '^lucide-react-native/dist/esm/icons/.+$': 'lucide-react-native',
  },
};
