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

import { BankConnectError, connectTrueLayer, isTrueLayerConnectInFlight, wasTrueLayerCallbackHandled } from '../lib/banking/trueLayer';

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
        expect(b).toBe(a);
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

describe('single-flight is per country', () => {
    it('a call for a different country is refused and opens nothing', async () => {
        const a = connectTrueLayer({ country: 'GB' });
        const other = connectTrueLayer({ country: 'FR' });
        const none = connectTrueLayer();
        other.catch(() => {});
        none.catch(() => {});
        await expect(other).rejects.toMatchObject({ name: 'BankConnectError', code: 'in_progress', message: 'A bank link is already in progress.' });
        await expect(none).rejects.toMatchObject({ code: 'in_progress' });
        await flush();
        expect(mockInvoke.mock.calls.filter(([fn]) => fn === 'truelayer-auth-url')).toHaveLength(1);
        expect(mockOpen).toHaveBeenCalledTimes(1);
        expect(mockInvoke.mock.calls[0][1]).toEqual({ body: { country: 'GB' } });
        // The refusal leaves the running flow alone.
        expect(isTrueLayerConnectInFlight()).toBe(true);
        releaseBrowser({ type: 'success', url: 'stashai://truelayer-callback?code=C&state=S1' });
        await expect(a).resolves.toMatchObject({ connectionId: 'c1' });
    });

    it('after it settles, another country may start', async () => {
        const a = connectTrueLayer({ country: 'GB' });
        await flush();
        releaseBrowser({ type: 'cancel' });
        await a.catch(() => {});
        const b = connectTrueLayer({ country: 'FR' });
        await flush();
        expect(mockInvoke.mock.calls.filter(([fn]) => fn === 'truelayer-auth-url').map((c) => c[1].body.country)).toEqual(['GB', 'FR']);
        releaseBrowser({ type: 'cancel' });
        await b.catch(() => {});
    });
});

describe('cancelling before the bank page opens', () => {
    let resolveAuthUrl: (v: unknown) => void;
    function slowAuthUrl() {
        mockInvoke.mockImplementation((fn: string) => {
            if (fn === 'truelayer-auth-url') return new Promise((resolve) => { resolveAuthUrl = resolve; });
            return Promise.resolve({ data: { connectionId: 'c1', institutionName: 'Monzo', accountCount: 1 }, error: null });
        });
    }

    it('aborting while the address is being fetched rejects at once, frees the slot, and never opens the page', async () => {
        slowAuthUrl();
        const ac = new AbortController();
        const run = connectTrueLayer({ country: 'GB', signal: ac.signal });
        await flush();
        expect(isTrueLayerConnectInFlight()).toBe(true);
        ac.abort();
        await expect(run).rejects.toMatchObject({ code: 'cancelled' });
        await flush();
        expect(isTrueLayerConnectInFlight()).toBe(false);
        // The address arrives later: nothing opens.
        resolveAuthUrl({ data: { authUrl: 'https://auth.example/late', state: 'S9' }, error: null });
        await flush();
        expect(mockOpen).not.toHaveBeenCalled();
    });

    it('a new flow can start the moment the old one is cancelled (even with its address still pending)', async () => {
        slowAuthUrl();
        const ac = new AbortController();
        const first = connectTrueLayer({ country: 'GB', signal: ac.signal });
        await flush();
        ac.abort();
        await first.catch(() => {});
        const ac2 = new AbortController();
        const second = connectTrueLayer({ country: 'FR', signal: ac2.signal });
        expect(second).not.toBe(first);
        await flush();
        expect(mockInvoke.mock.calls.filter(([fn]) => fn === 'truelayer-auth-url')).toHaveLength(2);
        ac2.abort();
        await second.catch(() => {});
        expect(isTrueLayerConnectInFlight()).toBe(false);
    });

    it('an already-aborted signal does nothing at all', async () => {
        const ac = new AbortController();
        ac.abort();
        await expect(connectTrueLayer({ signal: ac.signal })).rejects.toMatchObject({ code: 'cancelled' });
        expect(mockInvoke).not.toHaveBeenCalled();
        expect(mockOpen).not.toHaveBeenCalled();
    });

    it('aborting in the same tick the address arrives still does not open the page', async () => {
        const ac = new AbortController();
        mockInvoke.mockImplementation(async (fn: string) => {
            if (fn === 'truelayer-auth-url') { ac.abort(); return { data: { authUrl: 'https://auth.example/x', state: 'S1' }, error: null }; }
            return { data: {}, error: null };
        });
        await expect(connectTrueLayer({ signal: ac.signal })).rejects.toMatchObject({ code: 'cancelled' });
        expect(mockOpen).not.toHaveBeenCalled();
    });

    it('a cancel raised by the browser-open observer still stops the page from opening', async () => {
        const ac = new AbortController();
        await expect(connectTrueLayer({ signal: ac.signal, onBrowserOpen: () => ac.abort() })).rejects.toMatchObject({ code: 'cancelled' });
        expect(mockOpen).not.toHaveBeenCalled();
    });

    it('once the bank page is open, aborting has no effect: the link completes', async () => {
        const ac = new AbortController();
        const run = connectTrueLayer({ signal: ac.signal });
        await flush();
        expect(mockOpen).toHaveBeenCalledTimes(1);
        ac.abort();
        releaseBrowser({ type: 'success', url: 'stashai://truelayer-callback?code=C&state=S1' });
        await expect(run).resolves.toMatchObject({ connectionId: 'c1' });
    });

    it('a joiner\'s signal never cancels the flow it joined', async () => {
        const owner = connectTrueLayer({ country: 'GB' });
        const joinerAbort = new AbortController();
        const joined = connectTrueLayer({ country: 'GB', signal: joinerAbort.signal });
        expect(joined).toBe(owner);
        joinerAbort.abort();
        await flush();
        expect(mockOpen).toHaveBeenCalledTimes(1);
        releaseBrowser({ type: 'success', url: 'stashai://truelayer-callback?code=C&state=S1' });
        await expect(owner).resolves.toMatchObject({ connectionId: 'c1' });
    });
});

describe('wasTrueLayerCallbackHandled', () => {
    const realNow = Date.now.bind(Date);
    let offset = 0;
    beforeEach(() => {
        // Far enough from any earlier test's flow that the 10s window is clear.
        offset += 60_000;
        jest.spyOn(Date, 'now').mockImplementation(() => realNow() + offset);
    });
    afterEach(() => jest.restoreAllMocks());

    it('is false before any flow has reached the bank page', () => {
        expect(wasTrueLayerCallbackHandled('nope')).toBe(false);
        expect(wasTrueLayerCallbackHandled()).toBe(false);
    });

    it('a denied redirect: handled by state, and by the settle window, then expires', async () => {
        const run = connectTrueLayer();
        await flush();
        releaseBrowser({ type: 'success', url: 'stashai://truelayer-callback?error=access_denied&state=SD' });
        await run.catch(() => {});
        expect(isTrueLayerConnectInFlight()).toBe(false);
        expect(wasTrueLayerCallbackHandled('SD')).toBe(true);
        expect(wasTrueLayerCallbackHandled('other')).toBe(true); // a flow settled a moment ago
        expect(wasTrueLayerCallbackHandled()).toBe(true);
        offset += 11_000;
        expect(wasTrueLayerCallbackHandled('other')).toBe(false);
        expect(wasTrueLayerCallbackHandled('SD')).toBe(true); // the state stays remembered
    });

    it('a state mismatch and a missing code are both recorded', async () => {
        const a = connectTrueLayer();
        await flush();
        releaseBrowser({ type: 'success', url: 'stashai://truelayer-callback?code=C&state=WRONG' });
        await expect(a).rejects.toMatchObject({ code: 'invalid_callback' });
        expect(wasTrueLayerCallbackHandled('WRONG')).toBe(true);
        offset += 11_000;
        const b = connectTrueLayer();
        await flush();
        releaseBrowser({ type: 'success', url: 'stashai://truelayer-callback?state=NOCODE' });
        await expect(b).rejects.toMatchObject({ code: 'invalid_callback' });
        expect(wasTrueLayerCallbackHandled('NOCODE')).toBe(true);
    });

    it('a flow cancelled before the bank page opened leaves no trace (no redirect is coming)', async () => {
        const ac = new AbortController();
        ac.abort();
        await connectTrueLayer({ signal: ac.signal }).catch(() => {});
        expect(wasTrueLayerCallbackHandled()).toBe(false);
    });

    it('a user who dismissed the bank page counts as settled', async () => {
        const run = connectTrueLayer();
        await flush();
        releaseBrowser({ type: 'dismiss' });
        await run.catch(() => {});
        expect(wasTrueLayerCallbackHandled()).toBe(true);
    });

    it('remembers only a bounded number of states', async () => {
        for (let i = 0; i < 25; i++) {
            const run = connectTrueLayer();
            await flush();
            releaseBrowser({ type: 'success', url: `stashai://truelayer-callback?error=x&state=ST${i}` });
            await run.catch(() => {});
        }
        offset += 11_000;
        expect(wasTrueLayerCallbackHandled('ST24')).toBe(true);
        expect(wasTrueLayerCallbackHandled('ST0')).toBe(false);
    });
});
