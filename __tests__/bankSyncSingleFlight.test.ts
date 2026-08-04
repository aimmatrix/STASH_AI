/**
 * __tests__/bankSyncSingleFlight.test.ts
 *
 * Part of the dashboard pull-to-refresh freeze fix (fix/dashboard-refresh-freeze).
 *
 * The dashboard fires syncAllBankProviders() on EVERY pull-to-refresh, and a
 * provider sync takes 9–12s in practice. Without single-flighting, ten rapid
 * pulls stacked ten concurrent syncs, each writing rows that woke the realtime
 * `transactions`/`bank_accounts` listener and triggered yet more dashboard
 * refetches — the amplification that ultimately wedged the RefreshControl.
 *
 * Measured on device after the fix: nine pull-to-refreshes produced two actual
 * syncs, and the six calls that overlapped one another all resolved at the same
 * instant (durations 9644/8261/6878/5445/2726/1281ms — differing only by their
 * start offsets), i.e. one shared promise. These tests pin that behaviour.
 */

// expo-linking / expo-web-browser reach expo-modules-core, which explodes at
// load under jest (known project gotcha). Stub the native leaves.
jest.mock('expo-linking', () => ({
    createURL: jest.fn(() => 'stashai://callback'),
    openURL: jest.fn(),
}));

jest.mock('expo-web-browser', () => ({
    openAuthSessionAsync: jest.fn().mockResolvedValue({ type: 'cancel' }),
    dismissBrowser: jest.fn(),
}));

const mockInvoke = jest.fn();
const mockGetUser = jest.fn();

// The truelayer provider sync is a separate module with its own retry/backoff —
// out of scope here, and unmocked it stalls the suite.
jest.mock('../lib/banking/trueLayer', () => ({
    syncBankConnections: (...a: unknown[]) => mockInvoke(...a),
    formatBalance: jest.fn(() => ''),
}));

jest.mock('../lib/supabase', () => {
    const builder: any = new Proxy(
        {},
        {
            get(_t, prop) {
                if (prop === 'then') {
                    return (resolve: (v: unknown) => unknown) =>
                        resolve({ data: [{ provider: 'truelayer' }], error: null });
                }
                return () => builder;
            },
        },
    );
    return {
        supabase: {
            auth: { getUser: (...a: unknown[]) => mockGetUser(...a) },
            from: jest.fn(() => builder),
            functions: { invoke: (...a: unknown[]) => mockInvoke(...a) },
        },
    };
});

import { syncAllBankProviders } from '../lib/banking/enableBanking';

/** A promise plus its resolver, so a test can hold a sync open deliberately. */
function deferred<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((res) => {
        resolve = res;
    });
    return { promise, resolve };
}

beforeEach(() => {
    jest.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
});

describe('syncAllBankProviders single-flight', () => {
    it('shares one in-flight sync across overlapping callers', async () => {
        const gate = deferred<{ data: unknown; error: null }>();
        mockInvoke.mockReturnValue(gate.promise);

        // Ten rapid pull-to-refreshes.
        const calls = Array.from({ length: 10 }, () => syncAllBankProviders());

        // They are literally the same promise — no stacking.
        for (const c of calls) expect(c).toBe(calls[0]);

        gate.resolve({ synced: 1, failed: 0, errors: [], totals: { accounts: 0, transactions: 0 } } as any);
        const results = await Promise.all(calls);

        // One underlying provider sync, one shared result.
        expect(mockInvoke).toHaveBeenCalledTimes(1);
        for (const r of results) expect(r).toBe(results[0]);
    });

    it('releases the lock so a later refresh starts a fresh sync', async () => {
        mockInvoke.mockResolvedValue({
            synced: 1, failed: 0, errors: [], totals: { accounts: 0, transactions: 0 },
        });

        await syncAllBankProviders();
        await syncAllBankProviders();

        // Sequential (non-overlapping) pulls must each really sync.
        expect(mockInvoke).toHaveBeenCalledTimes(2);
    });

    it('releases the lock even when the sync rejects', async () => {
        mockInvoke.mockRejectedValueOnce(new Error('network down'));

        // syncAllBankProviders merges per-provider failures rather than throwing.
        await syncAllBankProviders();

        mockInvoke.mockResolvedValue({
            synced: 1, failed: 0, errors: [], totals: { accounts: 0, transactions: 0 },
        });
        await syncAllBankProviders();

        // A failed sync must not wedge the single-flight slot forever.
        expect(mockInvoke).toHaveBeenCalledTimes(2);
    });
});
