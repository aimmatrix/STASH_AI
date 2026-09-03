/* global jest */
// Jest mock for @sentry/react-native.
//
// The published package is ESM (`export { ... } from '@sentry/core'`) and lives
// under node_modules, which jest.config.js deliberately does NOT transform. Any
// module that imports Sentry — lib/gemini_v2.ts reports AI failures now — would
// otherwise fail to load in the Node test environment with "Unexpected token
// 'export'".
//
// Root __mocks__/<package> is picked up automatically for node_modules packages,
// so no jest.mock() call is needed in individual suites.
const noop = () => undefined;

module.exports = {
    init: jest.fn(noop),
    captureException: jest.fn(() => 'test-event-id'),
    captureMessage: jest.fn(() => 'test-event-id'),
    addBreadcrumb: jest.fn(noop),
    setTag: jest.fn(noop),
    setTags: jest.fn(noop),
    setContext: jest.fn(noop),
    setExtra: jest.fn(noop),
    setExtras: jest.fn(noop),
    setUser: jest.fn(noop),
    withScope: jest.fn((cb) => cb({ setTag: noop, setExtra: noop, setContext: noop })),
    flush: jest.fn(async () => true),
    wrap: jest.fn((c) => c),
    ReactNativeTracing: jest.fn(),
    ErrorBoundary: ({ children }) => children,
};
