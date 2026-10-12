/**
 * Offline queue flush for rows the screenshot scanner parks there:
 *   - `source` travels with the row so the flushed insert is tagged like a
 *     live save ('statement_scan'), not defaulted to 'manual';
 *   - bank-account rows move the account balance after the insert (expense →
 *     apply_transaction_to_account, income → add_income_to_account), the same
 *     two RPCs the live save path calls — the insert alone never moves
 *     bank_accounts.balance_minor;
 *   - wallet rows are untouched by this (still adjust_wallet_balance);
 *   - the dead letter is restored once per NEW app build, not on relaunch.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    flushQueue,
    restoreDeadLetterOnNewBuild,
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
const QUEUE_KEY = '@stashai_offline_queue';
const DEAD_LETTER_KEY = '@stashai_offline_dead_letter';
const BUILD_KEY = '@stashai_offline_dead_letter_build';

function makeSupabase() {
    const rpc = jest.fn().mockResolvedValue({ error: null });
    const insert = jest.fn().mockResolvedValue({ error: null });
    return {
        rpc,
        insert,
        auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: USER } } }) },
        // Rows queued without `account_currency` ask their account for it (bank_accounts.currency):
        // these are 2-decimal (GBP) accounts, so the x100 amounts below are unchanged.
        from: jest.fn((table: string) => table === 'bank_accounts'
            ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { currency: 'GBP' }, error: null }) }) }) }
            : { insert }),
    };
}

function storage(initial: Record<string, string | null>) {
    const store: Record<string, string | null> = { ...initial };
    (AsyncStorage.getItem as jest.Mock).mockImplementation(async (k: string) => store[k] ?? null);
    (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k: string, v: string) => { store[k] = v; });
    (AsyncStorage.removeItem as jest.Mock).mockImplementation(async (k: string) => { delete store[k]; });
    return store;
}

const txn = (over: Partial<OfflineTransaction>): OfflineTransaction => ({
    localId: 'l1',
    user_id: USER,
    amount: -20,
    merchant: 'Coffee',
    category: 'Food',
    created_at: '2026-09-11T11:00:00.000Z',
    queued_at: '2026-09-11T11:00:00.000Z',
    type: 'expense',
    ...over,
});

beforeEach(() => {
    jest.clearAllMocks();
});

describe('flushQueue — scanner rows', () => {
    it('sends source through on the insert and debits a bank account expense', async () => {
        storage({ [QUEUE_KEY]: JSON.stringify([txn({ source: 'statement_scan', bank_account_id: 'acct-1' })]) });
        const sb = makeSupabase();

        const result = await flushQueue(sb);

        expect(result).toMatchObject({ synced: 1, failed: 0, parked: 0 });
        expect(sb.insert.mock.calls[0][0]).toMatchObject({ source: 'statement_scan', bank_account_id: 'acct-1', type: 'expense' });
        expect(sb.rpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-1', p_amount_minor: 2000 });
        expect(sb.rpc).not.toHaveBeenCalledWith('adjust_wallet_balance', expect.anything());
    });

    it('credits a bank account income via add_income_to_account', async () => {
        storage({ [QUEUE_KEY]: JSON.stringify([txn({ amount: 250, type: 'income', source: 'statement_scan', bank_account_id: 'acct-1' })]) });
        const sb = makeSupabase();

        await flushQueue(sb);

        expect(sb.rpc).toHaveBeenCalledWith('add_income_to_account', { p_account_id: 'acct-1', p_amount_minor: 25000 });
    });

    it('marks the row settled BEFORE it leaves the queue, and a settled row is never settled again', async () => {
        const store = storage({ [QUEUE_KEY]: JSON.stringify([txn({ bank_account_id: 'acct-1' })]) });
        const writes: string[] = [];
        (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k: string, v: string) => { store[k] = v; if (k === QUEUE_KEY) writes.push(v); });
        const sb = makeSupabase();

        await flushQueue(sb);

        // First queue write after the RPC carries settled:true; the last one is the dequeue.
        expect(JSON.parse(writes[0])[0]).toMatchObject({ localId: 'l1', settled: true });
        expect(JSON.parse(writes[writes.length - 1])).toEqual([]);

        // Retry after a crash between settle and dequeue: insert hits 23505 → no second RPC.
        storage({ [QUEUE_KEY]: JSON.stringify([txn({ bank_account_id: 'acct-1', settled: true })]) });
        const sb2 = makeSupabase();
        sb2.insert.mockResolvedValue({ error: { code: '23505', message: 'duplicate key value violates unique constraint "idx_transactions_user_external_id"' } });
        const result = await flushQueue(sb2);
        expect(result).toMatchObject({ synced: 1 });
        expect(sb2.rpc).not.toHaveBeenCalled();
    });

    it('keeps the row queued (not synced) when the account RPC fails, so the balance is settled on the retry', async () => {
        const store = storage({ [QUEUE_KEY]: JSON.stringify([txn({ bank_account_id: 'acct-1' })]) });
        const sb = makeSupabase();
        sb.rpc.mockResolvedValue({ error: { code: 'PGRST301', message: 'JWT expired' } });

        const result = await flushQueue(sb);

        expect(result).toMatchObject({ synced: 0, failed: 1, parked: 0 });
        const queue = JSON.parse(store[QUEUE_KEY] ?? '[]');
        expect(queue).toHaveLength(1);
        expect(queue[0]).toMatchObject({ localId: 'l1', attempts: 1, lastError: 'JWT expired' });
        expect(queue[0].settled).toBeUndefined();
    });

    it('does not tag a plain manual row with a source', async () => {
        storage({ [QUEUE_KEY]: JSON.stringify([txn({})]) });
        const sb = makeSupabase();

        await flushQueue(sb);

        expect(sb.insert.mock.calls[0][0]).not.toHaveProperty('source');
        expect(sb.rpc).toHaveBeenCalledWith('adjust_wallet_balance', { p_user_id: USER, p_delta: -20 });
    });

    it('skips the account RPC for audit-only rows', async () => {
        storage({ [QUEUE_KEY]: JSON.stringify([txn({ bank_account_id: 'acct-1', skipWalletAdjust: true })]) });
        const sb = makeSupabase();

        await flushQueue(sb);

        expect(sb.rpc).not.toHaveBeenCalled();
    });
});

describe('restoreDeadLetterOnNewBuild', () => {
    const parked = { ...txn({ localId: 'p1', source: 'statement_scan' }), parkedAt: 'x', parkedReason: '23514', attempts: 1, lastError: '23514' };

    it('restores parked rows the first time a build runs, then not again', async () => {
        const store = storage({ [DEAD_LETTER_KEY]: JSON.stringify([parked]), [QUEUE_KEY]: '[]' });

        expect(await restoreDeadLetterOnNewBuild('2.2.5')).toBe(1);
        const queue = JSON.parse(store[QUEUE_KEY] ?? '[]');
        expect(queue).toHaveLength(1);
        expect(queue[0]).toMatchObject({ localId: 'p1', source: 'statement_scan', attempts: 0 });
        expect(store[DEAD_LETTER_KEY]).toBeUndefined();
        expect(store[BUILD_KEY]).toBe('2.2.5');

        // Same build again: park it again, relaunch → left alone.
        store[DEAD_LETTER_KEY] = JSON.stringify([parked]);
        expect(await restoreDeadLetterOnNewBuild('2.2.5')).toBe(0);
        expect(JSON.parse(store[DEAD_LETTER_KEY] ?? '[]')).toHaveLength(1);
    });

    it('ignores an empty build id', async () => {
        storage({ [DEAD_LETTER_KEY]: JSON.stringify([parked]) });
        expect(await restoreDeadLetterOnNewBuild('')).toBe(0);
    });
});
