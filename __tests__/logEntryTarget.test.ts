/**
 * lib/logEntryTarget.ts — where a "log today" tap lands. Never a paywall;
 * unknown or error means quick add.
 */
jest.mock('../lib/subscription', () => ({
    isProUser: jest.fn(),
    readLastKnownPro: jest.fn(),
}));
// Only for the real readLastKnownPro (jest.requireActual below): the real
// lib/subscription loads these at import time.
const mockStorage: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (key: string) => mockStorage[key] ?? null),
        setItem: jest.fn(async (key: string, value: string) => { mockStorage[key] = value; }),
        removeItem: jest.fn(async (key: string) => { delete mockStorage[key]; }),
    },
}));
jest.mock('expo-constants', () => ({
    __esModule: true,
    default: { appOwnership: null, executionEnvironment: 'standalone' },
}));
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: {
        getCustomerInfo: jest.fn(),
        getOfferings: jest.fn(),
        configure: jest.fn(),
        addCustomerInfoUpdateListener: jest.fn(),
        logIn: jest.fn(),
        logOut: jest.fn(),
        setLogLevel: jest.fn(),
    },
    LOG_LEVEL: { DEBUG: 'DEBUG' },
    PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL', LIFETIME: 'LIFETIME', CUSTOM: 'CUSTOM' },
}));
jest.mock('../lib/supabase', () => ({
    supabase: { auth: { getUser: jest.fn(async () => ({ data: { user: null } })) }, from: jest.fn() },
}));
jest.mock('../lib/scanAllowance', () => ({
    readCachedScanAllowance: jest.fn(),
}));

import { decideLogTarget, resolveLogTarget } from '../lib/logEntryTarget';
import { readCachedScanAllowance } from '../lib/scanAllowance';
import { isProUser, readLastKnownPro } from '../lib/subscription';

const lastKnownPro = readLastKnownPro as jest.Mock;
const cachedAllowance = readCachedScanAllowance as jest.Mock;
const livePro = isProUser as jest.Mock;

beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
    lastKnownPro.mockResolvedValue(false);
    cachedAllowance.mockResolvedValue(null);
    livePro.mockResolvedValue(false);
});

describe('decideLogTarget', () => {
    it.each([
        [{ isPro: true, freeLeft: null }, 'scanner'],
        [{ isPro: true, freeLeft: 0 }, 'scanner'],
        [{ isPro: false, freeLeft: 1 }, 'scanner'],
        [{ isPro: false, freeLeft: 0 }, 'quick_add'],
        [{ isPro: false, freeLeft: null }, 'quick_add'],
    ])('%j → %s', (input, expected) => {
        expect(decideLogTarget(input)).toBe(expected);
    });
});

describe('resolveLogTarget', () => {
    it.each([[null], [undefined], ['']])('sends no user (%p) to quick add without reading anything', async (uid) => {
        await expect(resolveLogTarget(uid)).resolves.toBe('quick_add');
        expect(lastKnownPro).not.toHaveBeenCalled();
        expect(livePro).not.toHaveBeenCalled();
    });

    it('uses cached Pro first, with no network read', async () => {
        lastKnownPro.mockResolvedValueOnce(true);
        await expect(resolveLogTarget('u1')).resolves.toBe('scanner');
        expect(lastKnownPro).toHaveBeenCalledWith('u1');
        expect(cachedAllowance).not.toHaveBeenCalled();
        expect(livePro).not.toHaveBeenCalled();
    });

    it('uses a cached free scan next', async () => {
        cachedAllowance.mockResolvedValueOnce({ remaining: 1, cap: 1, fetchedAt: 'x' });
        await expect(resolveLogTarget('u1')).resolves.toBe('scanner');
        expect(cachedAllowance).toHaveBeenCalledWith('u1');
        expect(livePro).not.toHaveBeenCalled();
    });

    it('falls through a used-up cached allowance to the live Pro read', async () => {
        cachedAllowance.mockResolvedValueOnce({ remaining: 0, cap: 1, fetchedAt: 'x' });
        livePro.mockResolvedValueOnce(true);
        await expect(resolveLogTarget('u1')).resolves.toBe('scanner');
    });

    it('sends a live non-Pro to quick add', async () => {
        await expect(resolveLogTarget('u1')).resolves.toBe('quick_add');
        expect(livePro).toHaveBeenCalledTimes(1);
    });

    it('gives up on a live read that never resolves and lands on quick add', async () => {
        jest.useFakeTimers();
        livePro.mockReturnValueOnce(new Promise<boolean>(() => {}));
        const p = resolveLogTarget('u1', { proTimeoutMs: 2500 });
        await jest.advanceTimersByTimeAsync(2499);
        let settled = false;
        void p.then(() => { settled = true; });
        await Promise.resolve();
        expect(settled).toBe(false);
        await jest.advanceTimersByTimeAsync(1);
        await expect(p).resolves.toBe('quick_add');
    });

    it('uses the 2500ms default timeout', async () => {
        jest.useFakeTimers();
        livePro.mockReturnValueOnce(new Promise<boolean>(() => {}));
        const p = resolveLogTarget('u1');
        await jest.advanceTimersByTimeAsync(2500);
        await expect(p).resolves.toBe('quick_add');
    });

    it('never throws: any failure is quick add', async () => {
        livePro.mockRejectedValueOnce(new Error('RevenueCat down'));
        await expect(resolveLogTarget('u1')).resolves.toBe('quick_add');
        lastKnownPro.mockRejectedValueOnce(new Error('storage'));
        await expect(resolveLogTarget('u1')).resolves.toBe('quick_add');
    });
});

describe('readLastKnownPro (lib/subscription, no network)', () => {
    const { readLastKnownPro: realReadLastKnownPro } =
        jest.requireActual('../lib/subscription') as typeof import('../lib/subscription');
    const key = (uid: string) => `@stashai:last_known_pro:${uid}`;

    beforeEach(() => {
        for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    });

    it("reads a renewing subscriber's '1' as Pro", async () => {
        mockStorage[key('u1')] = '1';
        await expect(realReadLastKnownPro('u1')).resolves.toBe(true);
        await expect(realReadLastKnownPro('u2')).resolves.toBe(false);
    });

    it('reads a finite window as Pro only until it expires', async () => {
        mockStorage[key('u1')] = JSON.stringify({ expiresAt: new Date(Date.now() + 60_000).toISOString() });
        await expect(realReadLastKnownPro('u1')).resolves.toBe(true);
        mockStorage[key('u1')] = JSON.stringify({ expiresAt: new Date(Date.now() - 60_000).toISOString() });
        await expect(realReadLastKnownPro('u1')).resolves.toBe(false);
    });

    it('is false on a miss, junk or no user id', async () => {
        await expect(realReadLastKnownPro('u1')).resolves.toBe(false);
        mockStorage[key('u1')] = 'not json';
        await expect(realReadLastKnownPro('u1')).resolves.toBe(false);
        mockStorage[key('u1')] = JSON.stringify({ expiresAt: 'garbage' });
        await expect(realReadLastKnownPro('u1')).resolves.toBe(false);
        mockStorage[key('u1')] = '0';
        await expect(realReadLastKnownPro('u1')).resolves.toBe(false);
        await expect(realReadLastKnownPro('')).resolves.toBe(false);
    });
});
