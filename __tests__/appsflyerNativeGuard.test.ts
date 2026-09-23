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

// D16 (BUILD_SPEC 2026-09-23): no App Tracking Transparency prompt. It popped
// over the Welcome screen at splash end; the SDK must still init and start.
test('a working SDK inits and starts without ever asking for tracking', async () => {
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
  let init: () => Promise<void> = async () => {};
  jest.isolateModules(() => {
   jest.doMock('react-native-appsflyer', () => ({ __esModule: true, default: sdk }));
   jest.doMock('expo-tracking-transparency', () => att);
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
// Review rejection. An OTA can't change the shipped 2.2.6 binary's native
// config, so this bites at the first native build that embeds this bundle: once
// app.json's version is past 2.2.6, either stop declaring tracking or restore
// the prompt (one line in lib/appsflyer.ts initAppsFlyer).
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
 // The helper is still in lib/appsflyer.ts (D16's flip is one line), and nothing calls it.
 expect(fs.readFileSync(path.join(root, lib), 'utf8')).toMatch(/export async function requestTrackingPermission\(/);
 expect(appCodeAsksForTracking()).toEqual([]);
});

test('a native build past 2.2.6 does not declare tracking unless the app asks for it', () => {
 const expo = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
 const manifest = expo.ios?.privacyManifests ?? {};
 const declared = {
  NSPrivacyTracking: manifest.NSPrivacyTracking === true,
  NSPrivacyTrackingDomains: Array.isArray(manifest.NSPrivacyTrackingDomains) ? manifest.NSPrivacyTrackingDomains : [],
 };
 const asks = appCodeAsksForTracking().length > 0;
 if (asks) {
  // Asking without the purpose string in the binary is not an option.
  expect(typeof expo.ios?.infoPlist?.NSUserTrackingUsageDescription).toBe('string');
  return;
 }
 if (compareVersions(String(expo.version), '2.2.6') <= 0) return;
 expect(declared).toEqual({ NSPrivacyTracking: false, NSPrivacyTrackingDomains: [] });
});
