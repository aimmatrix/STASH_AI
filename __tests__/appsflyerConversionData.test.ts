/**
 * Until 2026-10 nothing registered for AppsFlyer's conversion data, so even a working SDK reported to
 * the AppsFlyer dashboard only and never into PostHog or Supabase. initAppsFlyer now registers the
 * listener BEFORE start() and hands the data to whoever called setAppsFlyerConversionHandler.
 */

const mockTurboGet = jest.fn((_name: string): unknown => null);
jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, TurboModuleRegistry: { get: (name: string) => mockTurboGet(name) } }));
jest.mock('expo-constants', () => ({ default: { expoConfig: { extra: { appsflyerDevKey: 'test-key', appsflyerAppId: 'test-app' } } } }));

type Callbacks = { onConversionDataSuccess?: (d: Record<string, unknown>) => void; onConversionDataFail?: (e: unknown) => void };

function makeSdk(order: string[], withListener = true) {
    const sdk: Record<string, unknown> = {
        enableDebug: jest.fn().mockResolvedValue(undefined),
        init: jest.fn(async () => { order.push('init'); }),
        registerSessionReadyListener: jest.fn((onReady: () => void) => { order.push('ready-listener'); onReady(); return Promise.resolve(); }),
        start: jest.fn(async () => { order.push('start'); }),
        logEvent: jest.fn().mockResolvedValue(undefined),
        setCustomerUserId: jest.fn().mockResolvedValue(undefined),
    };
    if (withListener) {
        sdk.registerConversionListener = jest.fn(async (cb: Callbacks) => { order.push('conversion-listener'); sdk.callbacks = cb; });
    }
    return sdk as typeof sdk & { callbacks?: Callbacks; registerConversionListener?: jest.Mock; start: jest.Mock };
}

async function load(sdk: ReturnType<typeof makeSdk>) {
    mockTurboGet.mockReturnValue({});
    jest.resetModules();
    let mod!: typeof import('../lib/appsflyer');
    jest.isolateModules(() => {
        jest.doMock('react-native-appsflyer', () => ({ __esModule: true, default: sdk }));
        jest.doMock('expo-tracking-transparency', () => ({
            getTrackingPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted', canAskAgain: false }),
            requestTrackingPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
        }));
        jest.doMock('expo-application', () => ({ nativeApplicationVersion: '2.3.2' }));
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        mod = require('../lib/appsflyer');
    });
    return mod;
}

afterEach(() => {
    mockTurboGet.mockReturnValue(null);
    jest.useRealTimers();
});

test('registers for conversion data before start() and forwards the first-launch payload', async () => {
    jest.useFakeTimers();
    const order: string[] = [];
    const sdk = makeSdk(order);
    const af = await load(sdk);
    const handler = jest.fn();
    af.setAppsFlyerConversionHandler(handler);

    await af.initAppsFlyer();

    expect(order).toEqual(['init', 'conversion-listener', 'ready-listener', 'start']);
    const payload = { is_first_launch: true, af_status: 'Organic' };
    sdk.callbacks?.onConversionDataSuccess?.(payload);
    expect(handler).toHaveBeenCalledWith(payload);
});

test('a throwing handler never reaches the SDK, and a failed callback is swallowed', async () => {
    jest.useFakeTimers();
    const sdk = makeSdk([]);
    const af = await load(sdk);
    af.setAppsFlyerConversionHandler(() => { throw new Error('handler bug'); });
    await af.initAppsFlyer();
    expect(() => sdk.callbacks?.onConversionDataSuccess?.({ is_first_launch: true })).not.toThrow();
    expect(() => sdk.callbacks?.onConversionDataFail?.(new Error('no network'))).not.toThrow();
});

test('an SDK without registerConversionListener still starts (attribution stays unknown)', async () => {
    jest.useFakeTimers();
    const order: string[] = [];
    const sdk = makeSdk(order, false);
    const af = await load(sdk);
    await expect(af.initAppsFlyer()).resolves.toBeUndefined();
    expect(order).toEqual(['init', 'ready-listener', 'start']);
});

test('a listener that fails to register does not stop the SDK starting', async () => {
    jest.useFakeTimers();
    const order: string[] = [];
    const sdk = makeSdk(order);
    sdk.registerConversionListener = jest.fn().mockRejectedValue(new Error('rpc failed')) as never;
    const af = await load(sdk);
    await expect(af.initAppsFlyer()).resolves.toBeUndefined();
    expect(order).toEqual(['init', 'ready-listener', 'start']);
});

test('with no handler set, conversion data is dropped quietly', async () => {
    jest.useFakeTimers();
    const sdk = makeSdk([]);
    const af = await load(sdk);
    await af.initAppsFlyer();
    expect(() => sdk.callbacks?.onConversionDataSuccess?.({ is_first_launch: true })).not.toThrow();
});
