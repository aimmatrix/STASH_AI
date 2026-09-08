const mockSdkImport = jest.fn();
jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, TurboModuleRegistry: { get: () => null } }));
jest.mock('expo-constants', () => ({ default: { expoConfig: { extra: { appsflyerDevKey: 'test-key', appsflyerAppId: 'test-app' } } } }));
jest.mock('react-native-appsflyer', () => { mockSdkImport(); throw new Error('Missing native module'); });
import { initAppsFlyer } from '../lib/appsflyer';
test('an old binary never imports the SDK event emitter', async () => {
 await expect(initAppsFlyer()).resolves.toBeUndefined();
 expect(mockSdkImport).not.toHaveBeenCalled();
});
