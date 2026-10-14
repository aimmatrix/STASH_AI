/**
 * __tests__/trueLayerSingleFlight.test.ts
 *
 * connectTrueLayer is single-flight: concurrent calls share one flow (one
 * auth-url call, one bank page), the in-flight probe tells the fallback route
 * the in-app session owns the redirect code, and a failure still clears it.
 */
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

import { BankConnectError, connectTrueLayer, isTrueLayerConnectInFlight } from '../lib/banking/trueLayer';

let releaseBrowser: (value: unknown) => void;

beforeEach(() => {
    jest.clearAllMocks();
    mockInvoke.mockImplementation(async (fn: string) => {
        if (fn === 'truelayer-auth-url') return { data: { authUrl: 'https://auth.example/x', state: 'S1' }, error: null };
        if (fn === 'truelayer-callback') return { data: { connectionId: 'c1', institutionName: 'Monzo', accountCount: 2 }, error: null };
        return { data: {}, error: null };
    });
    mockOpen.mockImplementation(() => new Promise((resolve) => { releaseBrowser = resolve; }));
});

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('connectTrueLayer single-flight', () => {
    it('concurrent calls share one flow and one auth-url invoke', async () => {
        const a = connectTrueLayer({ country: 'GB' });
        const b = connectTrueLayer({ country: 'GB' });
        const c = connectTrueLayer();
        expect(b).toBe(a);
        expect(c).toBe(a);
        await flush();
        expect(mockInvoke.mock.calls.filter(([fn]) => fn === 'truelayer-auth-url')).toHaveLength(1);
        expect(mockOpen).toHaveBeenCalledTimes(1);
        releaseBrowser({ type: 'success', url: 'stashai://truelayer-callback?code=C&state=S1' });
        await expect(a).resolves.toMatchObject({ connectionId: 'c1' });
        expect(mockInvoke.mock.calls.filter(([fn]) => fn === 'truelayer-callback')).toHaveLength(1);
    });

    it('reports in flight while running and clears afterwards', async () => {
        expect(isTrueLayerConnectInFlight()).toBe(false);
        const run = connectTrueLayer();
        expect(isTrueLayerConnectInFlight()).toBe(true);
        await flush();
        releaseBrowser({ type: 'success', url: 'stashai://truelayer-callback?code=C&state=S1' });
        await run;
        expect(isTrueLayerConnectInFlight()).toBe(false);
    });

    it('clears after a cancelled flow and then allows a fresh one', async () => {
        const first = connectTrueLayer();
        await flush();
        releaseBrowser({ type: 'cancel' });
        await expect(first).rejects.toMatchObject({ code: 'cancelled' });
        expect(isTrueLayerConnectInFlight()).toBe(false);
        const second = connectTrueLayer();
        expect(second).not.toBe(first);
        await flush();
        releaseBrowser({ type: 'success', url: 'stashai://truelayer-callback?code=C&state=S1' });
        await second;
        expect(mockInvoke.mock.calls.filter(([fn]) => fn === 'truelayer-auth-url')).toHaveLength(2);
    });

    it('carries the provider error value on a denied redirect, without the URL', async () => {
        const run = connectTrueLayer();
        await flush();
        releaseBrowser({ type: 'success', url: 'stashai://truelayer-callback?error=access_denied&error_description=nope&code=SECRET' });
        const err = await run.catch((e) => e);
        expect(err).toBeInstanceOf(BankConnectError);
        expect(err.providerError).toBe('access_denied');
        expect(err.message).not.toContain('SECRET');
    });

    it('calls the browser hooks around the bank page and survives a throwing observer', async () => {
        const order: string[] = [];
        const run = connectTrueLayer({
            onBrowserOpen: () => { order.push('open'); throw new Error('observer bug'); },
            onBrowserReturn: () => order.push('return'),
        });
        await flush();
        expect(order).toEqual(['open']);
        releaseBrowser({ type: 'success', url: 'stashai://truelayer-callback?code=C&state=S1' });
        await run;
        expect(order).toEqual(['open', 'return']);
    });

    it('existing callers of BankConnectError are unaffected by the optional third argument', () => {
        const e = new BankConnectError('x', 'unknown');
        expect(e.providerError).toBeUndefined();
        expect(e.name).toBe('BankConnectError');
    });
});
