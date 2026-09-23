const mockSdkImport = jest.fn();
const mockTurboGet = jest.fn((_name: string): unknown => null);
jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, TurboModuleRegistry: { get: (name: string) => mockTurboGet(name) } }));
jest.mock('expo-constants', () => ({ default: { expoConfig: { extra: { appsflyerDevKey: 'test-key', appsflyerAppId: 'test-app' } } } }));
jest.mock('react-native-appsflyer', () => { mockSdkImport(); throw new Error('Missing native module'); });
import { initAppsFlyer } from '../lib/appsflyer';
test('an old binary never imports the SDK event emitter', async () => {
 await expect(initAppsFlyer()).resolves.toBeUndefined();
 expect(mockSdkImport).not.toHaveBeenCalled();
});

// D16 (BUILD_SPEC 2026-09-23) follows the BINARY: a binary past
// LAST_TRACKING_DECLARED_NATIVE_VERSION never asks for tracking; one that
// still declares it (every binary up to 2.2.6) keeps asking, or its AppsFlyer
// traffic is blocked on iOS 17+. The SDK must init and start either way.
function makeSdk() {
 return {
  enableDebug: jest.fn().mockResolvedValue(undefined),
  init: jest.fn().mockResolvedValue(undefined),
  registerSessionReadyListener: jest.fn((onReady: () => void) => { onReady(); return Promise.resolve(); }),
  start: jest.fn().mockResolvedValue(undefined),
  logEvent: jest.fn().mockResolvedValue(undefined),
  setCustomerUserId: jest.fn().mockResolvedValue(undefined),
 };
}

test.each([
 ['2.2.6', true],
 ['2.2.5', true],
 ['2.2.7', false],
 ['3.0', false],
 [null, false],
])('a %s binary asks for tracking: %s (and starts the SDK)', async (nativeVersion, asks) => {
 jest.useFakeTimers();
 try {
  const sdk = makeSdk();
  const att = {
   getTrackingPermissionsAsync: jest.fn().mockResolvedValue({ status: 'undetermined', canAskAgain: true }),
   requestTrackingPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  };
  mockTurboGet.mockReturnValue({});
  // A fresh lib/appsflyer per case: its init promise is module state.
  jest.resetModules();
  let init: () => Promise<void> = async () => {};
  jest.isolateModules(() => {
   jest.doMock('react-native-appsflyer', () => ({ __esModule: true, default: sdk }));
   jest.doMock('expo-tracking-transparency', () => att);
   jest.doMock('expo-application', () => ({ nativeApplicationVersion: nativeVersion }));
   // eslint-disable-next-line @typescript-eslint/no-require-imports
   init = (require('../lib/appsflyer') as typeof import('../lib/appsflyer')).initAppsFlyer;
  });
  await expect(init()).resolves.toBeUndefined();
  expect(sdk.start).toHaveBeenCalledTimes(1);
  expect(att.requestTrackingPermissionsAsync).toHaveBeenCalledTimes(asks ? 1 : 0);
 } finally {
  mockTurboGet.mockReturnValue(null);
  jest.useRealTimers();
 }
});

test('a working SDK inits and starts without asking when the binary version is unreadable', async () => {
 jest.useFakeTimers();
 try {
  const sdk = {
   enableDebug: jest.fn().mockResolvedValue(undefined),
   init: jest.fn().mockResolvedValue(undefined),
   registerSessionReadyListener: jest.fn((onReady: () => void) => { onReady(); return Promise.resolve(); }),
   start: jest.fn().mockResolvedValue(undefined),
   logEvent: jest.fn().mockResolvedValue(undefined),
   setCustomerUserId: jest.fn().mockResolvedValue(undefined),
  };
  const att = {
   getTrackingPermissionsAsync: jest.fn().mockResolvedValue({ status: 'undetermined', canAskAgain: true }),
   requestTrackingPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  };
  mockTurboGet.mockReturnValue({});
  // A fresh lib/appsflyer per case: its init promise is module state.
  jest.resetModules();
  let init: () => Promise<void> = async () => {};
  jest.isolateModules(() => {
   jest.doMock('react-native-appsflyer', () => ({ __esModule: true, default: sdk }));
   jest.doMock('expo-tracking-transparency', () => att);
   jest.doMock('expo-application', () => { throw new Error('no expo-application in this binary'); });
   // eslint-disable-next-line @typescript-eslint/no-require-imports
   init = (require('../lib/appsflyer') as typeof import('../lib/appsflyer')).initAppsFlyer;
  });
  await expect(init()).resolves.toBeUndefined();
  expect(sdk.init).toHaveBeenCalledWith({ devKey: 'test-key', appId: 'test-app' });
  expect(sdk.start).toHaveBeenCalledTimes(1);
  expect(att.requestTrackingPermissionsAsync).not.toHaveBeenCalled();
  expect(att.getTrackingPermissionsAsync).not.toHaveBeenCalled();
 } finally {
  mockTurboGet.mockReturnValue(null);
  jest.useRealTimers();
 }
});

// D16 against the native config. app.json still declares tracking (the privacy
// manifest's NSPrivacyTracking and the AppsFlyer NSPrivacyTrackingDomains). On
// iOS 17+ requests to declared tracking domains fail unless ATT was granted, so
// declaring tracking while never asking blocks attribution, and is a common App
// Review rejection. The app asks exactly on binaries up to
// LAST_TRACKING_DECLARED_NATIVE_VERSION (2.2.6), so an OTA to the shipped
// binary stays consistent. The first native build past it never asks, so it
// must stop declaring tracking (or the constant is raised to undo D16).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('fs') as typeof import('fs');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require('path') as typeof import('path');
const root = path.join(__dirname, '..');

/** Code only: comments may name the helper; `//` inside a URL is kept. */
function stripComments(src: string): string {
 return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/** A call of the kept helper, or a direct ATT request outside it. */
function asksForTracking(src: string, file: string): boolean {
 const code = stripComments(src).replace(/function\s+requestTrackingPermission\s*\(/g, '');
 if (/\brequestTrackingPermission\s*\(/.test(code)) return true;
 return file !== path.join('lib', 'appsflyer.ts') && /\brequestTrackingPermissionsAsync\s*\(/.test(code);
}

function appCodeAsksForTracking(): string[] {
 const callers: string[] = [];
 const walk = (dir: string) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
   const full = path.join(dir, entry.name);
   if (entry.isDirectory()) { if (entry.name !== 'node_modules') walk(full); continue; }
   if (!/\.(tsx?|jsx?)$/.test(entry.name)) continue;
   const file = path.relative(root, full);
   if (asksForTracking(fs.readFileSync(full, 'utf8'), file)) callers.push(file);
  }
 };
 for (const dir of ['app', 'lib', 'components', 'hooks', 'context']) {
  if (fs.existsSync(path.join(root, dir))) walk(path.join(root, dir));
 }
 return callers;
}

/** Negative, zero or positive, like a comparator. */
function compareVersions(a: string, b: string): number {
 const pa = a.split('.').map(Number);
 const pb = b.split('.').map(Number);
 for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
  const d = (pa[i] ?? 0) - (pb[i] ?? 0);
  if (d !== 0) return d;
 }
 return 0;
}

test('the tracking-call detector sees a call, not the kept helper or a comment', () => {
 const lib = path.join('lib', 'appsflyer.ts');
 expect(asksForTracking('export async function requestTrackingPermission(): Promise<void> {}', lib)).toBe(false);
 expect(asksForTracking('// call requestTrackingPermission() here\n/* or requestTrackingPermission() */', lib)).toBe(false);
 expect(asksForTracking('      await requestTrackingPermission();', lib)).toBe(true);
 expect(asksForTracking('att.requestTrackingPermissionsAsync();', lib)).toBe(false);
 expect(asksForTracking('await requestTrackingPermissionsAsync();', path.join('app', 'x.tsx'))).toBe(true);
 // The only caller is initAppsFlyer, and only behind binaryDeclaresTracking.
 const src = fs.readFileSync(path.join(root, lib), 'utf8');
 expect(src).toMatch(/export async function requestTrackingPermission\(/);
 expect(appCodeAsksForTracking()).toEqual([lib]);
 const calls = (stripComments(src).match(/^.*\brequestTrackingPermission\s*\(\s*\).*$/gm) ?? [])
  .filter((line) => !/function\s+requestTrackingPermission\s*\(/.test(line));
 expect(calls).toEqual([
  expect.stringMatching(/if \(binaryDeclaresTracking\(readNativeAppVersion\(\)\)\) await requestTrackingPermission\(\);/),
 ]);
});

test('the native config matches the binary-gated ATT prompt (D16)', () => {
 const { LAST_TRACKING_DECLARED_NATIVE_VERSION } = jest.requireActual('../lib/appsflyer') as typeof import('../lib/appsflyer');
 const expo = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
 const manifest = expo.ios?.privacyManifests ?? {};
 // The plugin line, not a mention in a comment.
 const config = stripComments(fs.readFileSync(path.join(root, 'app.config.js'), 'utf8'));
 const declared = {
  NSPrivacyTracking: manifest.NSPrivacyTracking === true,
  NSPrivacyTrackingDomains: Array.isArray(manifest.NSPrivacyTrackingDomains) ? manifest.NSPrivacyTrackingDomains : [],
  NSUserTrackingUsageDescription: typeof expo.ios?.infoPlist?.NSUserTrackingUsageDescription === 'string',
  plugin: /['"]expo-tracking-transparency['"]/.test(config),
 };
 if (compareVersions(String(expo.version), LAST_TRACKING_DECLARED_NATIVE_VERSION) <= 0) {
  // This binary asks, so it needs the purpose string it asks with (asking
  // without it crashes iOS) and the native module that asks.
  expect(declared.NSUserTrackingUsageDescription).toBe(true);
  expect(declared.plugin).toBe(true);
  return;
 }
 // A build past it never asks, so it must not declare tracking either: remove
 // app.json ios.privacyManifests.NSPrivacyTracking (or set it false) and
 // NSPrivacyTrackingDomains, ios.infoPlist.NSUserTrackingUsageDescription, and
 // the 'expo-tracking-transparency' plugin in app.config.js (the plugin writes
 // a default usage string back), and update the App Store privacy answers.
 // Or raise LAST_TRACKING_DECLARED_NATIVE_VERSION to undo D16.
 expect(declared).toEqual({ NSPrivacyTracking: false, NSPrivacyTrackingDomains: [], NSUserTrackingUsageDescription: false, plugin: false });
});
