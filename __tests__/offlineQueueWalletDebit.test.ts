/**
 * Regression: offline queue flush must DEBIT the manual wallet balance for
 * wallet-funded (non-bank) transactions. The insert alone never moves the
 * balance (the AFTER INSERT trigger writes the dead current_account_balance
 * column), so before the fix an offline wallet expense showed in the feed but
 * the wallet number never dropped. Bank-account rows keep their balance on the
 * account and must NOT hit adjust_wallet_balance.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import {
    flushQueue,
    flushQueueSafe,
    startAutoSync,
    type OfflineTransaction,
} from '../lib/offlineQueue';

jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
}));

jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: jest.fn(), fetch: jest.fn() },
}));

// The queue's analytics (offline_record_resolved) reach PostHog through lib/analytics: never the network here.
jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn() } }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: jest.fn() }));

const USER = 'user-1';

function makeSupabase() {
    const rpc = jest.fn().mockResolvedValue({ error: null });
    const insert = jest.fn().mockResolvedValue({ error: null });
    return {
        rpc,
        insert,
        auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: USER } } }) },
        from: jest.fn(() => ({ insert })),
    };
}

function queueOf(txns: OfflineTransaction[]) {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify(txns));
}

const baseTxn = (over: Partial<OfflineTransaction>): OfflineTransaction => ({
    localId: 'l1',
    user_id: USER,
    amount: -20,
    merchant: 'Coffee',
    category: 'Food',
    created_at: '2026-07-06T00:00:00.000Z',
    queued_at: '2026-07-06T00:00:00.000Z',
    type: 'expense',
    ...over,
});

describe('flushQueue wallet debit', () => {
    beforeEach(() => jest.clearAllMocks());

    it('debits the wallet by the signed amount for a wallet expense', async () => {
        queueOf([baseTxn({ amount: -20 })]);
        const sb = makeSupabase();

        const res = await flushQueue(sb as never);

        expect(res).toEqual({ synced: 1, failed: 0, parked: 0 });
        expect(sb.rpc).toHaveBeenCalledWith('adjust_wallet_balance', {
            p_user_id: USER,
            p_delta: -20,
        });
    });

    it('does NOT debit the wallet for a bank-account transaction', async () => {
        queueOf([baseTxn({ amount: -20, bank_account_id: 'acct-9' })]);
        const sb = makeSupabase();

        await flushQueue(sb as never);

        // The account is settled via apply_transaction_to_account instead
        // (see offlineQueueBankSettle.test.ts) — the wallet must not move.
        expect(sb.rpc).not.toHaveBeenCalledWith('adjust_wallet_balance', expect.anything());
    });

    it('credits the wallet for queued income (positive delta)', async () => {
        queueOf([baseTxn({ amount: 50, type: 'income' })]);
        const sb = makeSupabase();

        await flushQueue(sb as never);

        expect(sb.rpc).toHaveBeenCalledWith('adjust_wallet_balance', {
            p_user_id: USER,
            p_delta: 50,
        });
    });
});

describe('flushQueueSafe sync lock', () => {
    beforeEach(() => jest.clearAllMocks());

    it('reports that retry did not start while auto-sync owns the lock', async () => {
        queueOf([baseTxn({})]);
        let netInfoListener:
            | ((state: { isConnected: boolean; isInternetReachable: boolean }) => Promise<void>)
            | undefined;
        (NetInfo.addEventListener as jest.Mock).mockImplementation((listener) => {
            netInfoListener = listener;
            return jest.fn();
        });

        let resolveUser!: (value: { data: { user: { id: string } } }) => void;
        const sb = makeSupabase();
        sb.auth.getUser.mockImplementation(
            () =>
                new Promise((resolve) => {
                    resolveUser = resolve;
                }),
        );

        const stop = startAutoSync(sb as never);
        const autoSyncPromise = netInfoListener?.({
            isConnected: true,
            isInternetReachable: true,
        });
        await Promise.resolve();

        await expect(flushQueueSafe(sb as never)).resolves.toEqual({
            synced: 0,
            failed: 0,
            parked: 0,
            started: false,
        });

        resolveUser({ data: { user: { id: USER } } });
        await autoSyncPromise;
        stop();
    });
});
