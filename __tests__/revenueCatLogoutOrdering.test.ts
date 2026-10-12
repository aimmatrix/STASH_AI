/**
 * __tests__/revenueCatLogoutOrdering.test.ts
 *
 * AuthContext.signOut stops waiting for logOutRevenueCat after 4 s, but the SDK
 * call keeps running. The next account's initRevenueCat must never be undone by
 * the previous account's late logOut (lib/subscription.ts).
 */
jest.mock('expo-constants', () => ({
    __esModule: true,
    default: { appOwnership: null, executionEnvironment: 'standalone' },
}));

const mockLogIn = jest.fn();
const mockLogOut = jest.fn();
const mockConfigure = jest.fn();
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: {
        configure: (...a: unknown[]) => mockConfigure(...a),
        logIn: (...a: unknown[]) => mockLogIn(...a),
        logOut: (...a: unknown[]) => mockLogOut(...a),
        addCustomerInfoUpdateListener: jest.fn(),
        setLogLevel: jest.fn(),
        getCustomerInfo: jest.fn(),
        getOfferings: jest.fn(),
    },
    LOG_LEVEL: { DEBUG: 'DEBUG' },
    PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL' },
}));
jest.mock('../lib/supabase', () => ({
    supabase: { from: jest.fn(), auth: { getUser: jest.fn(), getSession: jest.fn() } },
}));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));

type Sub = typeof import('../lib/subscription');

/** A fresh module per test: the RevenueCat state is module-level. */
function load(): Sub {
    let mod!: Sub;
    jest.isolateModules(() => {
        mod = require('../lib/subscription') as Sub;
    });
    return mod;
}

const deferred = () => {
    let resolve!: () => void;
    const promise = new Promise<void>((r) => { resolve = r; });
    return { promise, resolve };
};
const tick = () => new Promise((r) => setImmediate(r));

beforeEach(() => {
    jest.clearAllMocks();
    mockLogIn.mockResolvedValue({});
});
afterEach(() => jest.useRealTimers());

it('logIn of the next account waits for the pending logOut, then configures fresh', async () => {
    const { initRevenueCat, logOutRevenueCat } = load();
    await initRevenueCat('alice');
    expect(mockConfigure).toHaveBeenCalledWith(expect.objectContaining({ appUserID: 'alice' }));

    const out = deferred();
    mockLogOut.mockReturnValueOnce(out.promise);
    void logOutRevenueCat();
    const signIn = initRevenueCat('bob');
    await tick();
    // bob is not identified while alice's logOut is still running.
    expect(mockLogIn).not.toHaveBeenCalled();
    expect(mockConfigure).toHaveBeenCalledTimes(1);

    out.resolve();
    await signIn;
    // The logOut finished first, so bob is set up exactly as before the fix.
    expect(mockConfigure).toHaveBeenCalledTimes(2);
    expect(mockConfigure).toHaveBeenLastCalledWith(expect.objectContaining({ appUserID: 'bob' }));
    expect(mockLogOut.mock.invocationCallOrder[0]).toBeLessThan(mockConfigure.mock.invocationCallOrder[1]);
});

it('a logOut that outlives the wait re-identifies the next account when it lands', async () => {
    jest.useFakeTimers();
    const { initRevenueCat, logOutRevenueCat, RC_PENDING_LOGOUT_WAIT_MS } = load();
    await initRevenueCat('alice');

    const out = deferred();
    mockLogOut.mockReturnValueOnce(out.promise);
    void logOutRevenueCat();
    const signIn = initRevenueCat('bob');
    await jest.advanceTimersByTimeAsync(RC_PENDING_LOGOUT_WAIT_MS);
    await signIn;
    // Bounded: bob is identified after the wait even though logOut never answered.
    expect(mockLogIn).toHaveBeenCalledTimes(1);
    expect(mockLogIn).toHaveBeenLastCalledWith('bob');

    // alice's logOut finally lands and would leave RevenueCat anonymous...
    out.resolve();
    await jest.advanceTimersByTimeAsync(0);
    // ...so bob is identified again, after it.
    expect(mockLogIn).toHaveBeenCalledTimes(2);
    expect(mockLogIn).toHaveBeenLastCalledWith('bob');
    expect(mockLogOut.mock.invocationCallOrder[0]).toBeLessThan(mockLogIn.mock.invocationCallOrder[1]);
});

it('with no logOut pending, sign-in is unchanged', async () => {
    const { initRevenueCat } = load();
    await initRevenueCat('alice');
    await initRevenueCat('alice');
    expect(mockConfigure).toHaveBeenCalledTimes(1);
    expect(mockLogIn).toHaveBeenCalledWith('alice');
    expect(mockLogOut).not.toHaveBeenCalled();
});

it('a logOut with no sign-in after it leaves RevenueCat signed out', async () => {
    const { initRevenueCat, logOutRevenueCat } = load();
    await initRevenueCat('alice');
    mockLogOut.mockResolvedValueOnce({});
    await logOutRevenueCat();
    expect(mockLogIn).not.toHaveBeenCalled();
    // Configured again on the next sign-in, as before.
    await initRevenueCat('carol');
    expect(mockConfigure).toHaveBeenCalledTimes(2);
});
