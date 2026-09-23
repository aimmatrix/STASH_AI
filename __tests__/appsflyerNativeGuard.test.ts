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
