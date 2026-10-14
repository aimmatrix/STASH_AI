/**
 * __tests__/trueLayerCallbackOrder.test.tsx
 *
 * The real lib/banking/trueLayer.ts and the real fallback route together, in
 * both orders the Android redirect can take:
 *   A. the route mounts while the in-app flow is still running (in flight);
 *   B. the flow has already rejected on the redirect (?error=, state mismatch,
 *      missing code) and cleared its in-flight slot before the route mounts.
 * In both the route must leave quietly: no second Alert, no edge call that
 * could post a stale single-use code. A stray link well after any flow still
 * runs the callback.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, render } from '@testing-library/react-native';

jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ hasCompletedOnboarding: false }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
let mockParams: Record<string, string> = {};
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
    router: { replace: (...a: unknown[]) => mockReplace(...a) },
    useLocalSearchParams: () => mockParams,
}));
const mockSafeGoBack = jest.fn();
jest.mock('../lib/navigation', () => ({ safeGoBack: (...a: unknown[]) => mockSafeGoBack(...a) }));
jest.mock('../lib/featureGates', () => ({ isFeatureAvailable: () => true }));
jest.mock('../components/FeatureUnavailable', () => () => null);
const mockInvoke = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => mockInvoke(...a) } } }));
const mockOpen = jest.fn();
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: (...a: unknown[]) => mockOpen(...a) }));
jest.mock('expo-linking', () => ({
    createURL: (p: string) => `stashai://${p}`,
    parse: (url: string) => {
        const q = url.split('?')[1] ?? '';
        const queryParams: Record<string, string> = {};
        for (const part of q.split('&').filter(Boolean)) {
            const [k, v] = part.split('=');
            queryParams[k] = decodeURIComponent(v ?? '');
        }
        return { queryParams };
    },
}));

import TrueLayerCallbackScreen from '../app/truelayer-callback';
import { connectTrueLayer, isTrueLayerConnectInFlight } from '../lib/banking/trueLayer';

let releaseBrowser: (value: unknown) => void;
const flush = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const realNow = Date.now.bind(Date);
let offset = 0;

beforeEach(() => {
    jest.clearAllMocks();
    offset += 60_000; // each test starts outside the previous flow's 10s window
    jest.spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockParams = {};
    mockInvoke.mockImplementation(async (fn: string) => {
        if (fn === 'truelayer-auth-url') return { data: { authUrl: 'https://auth.example/x', state: 'S1' }, error: null };
        return { data: { connectionId: 'c1', institutionName: 'Monzo', accountCount: 1 }, error: null };
    });
    mockOpen.mockImplementation(() => new Promise((resolve) => { releaseBrowser = resolve; }));
});
afterEach(() => jest.restoreAllMocks());

const callbackCalls = () => mockInvoke.mock.calls.filter(([fn]) => fn === 'truelayer-callback');

describe('order A: the route mounts while the flow is running', () => {
    it('leaves quietly', async () => {
        const run = connectTrueLayer({ country: 'GB' });
        await flush();
        expect(isTrueLayerConnectInFlight()).toBe(true);
        mockParams = { code: 'C', state: 'S1' };
        render(<TrueLayerCallbackScreen />);
        await flush();
        expect(callbackCalls()).toHaveLength(0);
        expect(Alert.alert).not.toHaveBeenCalled();
        expect(mockSafeGoBack).toHaveBeenCalledWith('/(auth)/onboarding');
        releaseBrowser({ type: 'cancel' });
        await run.catch(() => {});
    });
});

describe('order B: the flow already failed on the redirect', () => {
    it.each([
        ['provider error', 'error=access_denied&error_description=nope&state=S1', { error: 'access_denied', error_description: 'nope', state: 'S1' }],
        ['state mismatch', 'code=STALE&state=WRONG', { code: 'STALE', state: 'WRONG' }],
        ['missing code', 'state=S1', { state: 'S1' }],
        ['provider error without a state', 'error=server_error', { error: 'server_error' }],
    ])('%s: the route runs after the flow rejected and leaves quietly', async (_l, query, params) => {
        const run = connectTrueLayer({ country: 'GB' });
        await flush();
        releaseBrowser({ type: 'success', url: `stashai://truelayer-callback?${query}` });
        await expect(run).rejects.toMatchObject({ code: 'invalid_callback' });
        expect(isTrueLayerConnectInFlight()).toBe(false); // the route cannot rely on the in-flight probe
        mockParams = params;
        render(<TrueLayerCallbackScreen />);
        await flush();
        expect(callbackCalls()).toHaveLength(0);
        expect(Alert.alert).not.toHaveBeenCalled();
        expect(mockSafeGoBack).toHaveBeenCalledWith('/(auth)/onboarding');
    });
});

describe('a stray link long after any flow', () => {
    it('still runs the callback once', async () => {
        const run = connectTrueLayer({ country: 'GB' });
        await flush();
        releaseBrowser({ type: 'cancel' });
        await run.catch(() => {});
        offset += 11_000;
        mockParams = { code: 'LATE', state: 'OTHER' };
        render(<TrueLayerCallbackScreen />);
        await flush();
        expect(callbackCalls()).toHaveLength(1);
        expect(callbackCalls()[0][1]).toEqual({ body: { code: 'LATE', state: 'OTHER' } });
    });
});
