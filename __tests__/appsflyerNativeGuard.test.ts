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

// D16 again, statically: the prompt must not come back from anywhere in the app,
// not just from lib/appsflyer.ts. Comments may name the package; code may not
// import it or ask.
test('no app code imports expo-tracking-transparency or requests tracking', () => {
 // eslint-disable-next-line @typescript-eslint/no-require-imports
 const fs = require('fs') as typeof import('fs');
 // eslint-disable-next-line @typescript-eslint/no-require-imports
 const path = require('path') as typeof import('path');
 const root = path.join(__dirname, '..');
 const offenders: string[] = [];
 const walk = (dir: string) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
   const full = path.join(dir, entry.name);
   if (entry.isDirectory()) { if (entry.name !== 'node_modules') walk(full); continue; }
   if (!/\.(tsx?|jsx?)$/.test(entry.name)) continue;
   const src = fs.readFileSync(full, 'utf8');
   if (/(require\(|from\s+|import\()\s*['"]expo-tracking-transparency['"]|requestTrackingPermissionsAsync\s*\(/.test(src)) {
    offenders.push(path.relative(root, full));
   }
  }
 };
 for (const dir of ['app', 'lib', 'components', 'hooks', 'context']) {
  if (fs.existsSync(path.join(root, dir))) walk(path.join(root, dir));
 }
 expect(offenders).toEqual([]);
});
