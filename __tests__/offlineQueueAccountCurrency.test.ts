/**
 * A queued bank-account row is settled later, by the flush, with no account
 * picker to ask. The balance RPC amount is in the ACCOUNT's minor units
 * (OMR: 1000 baisa per rial), so the queued item carries `account_currency`.
 * Rows queued before the field existed have none and settle at x100, as they
 * always did.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { flushQueue, type OfflineTransaction } from '../lib/offlineQueue';

jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
}));
jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: jest.fn(), fetch: jest.fn() },
}));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: jest.fn() }));

const USER = 'user-1';
const QUEUE_KEY = '@stashai_offline_queue';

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
    amount: -1.234,
    merchant: 'Lulu',
    category: 'Food',
    created_at: '2026-09-11T11:00:00.000Z',
    queued_at: '2026-09-11T11:00:00.000Z',
    type: 'expense',
    bank_account_id: 'acct-omr',
    ...over,
});

beforeEach(() => {
    jest.clearAllMocks();
});

describe('flushQueue settles a bank account in the account currency', () => {
    it('debits an OMR account 1234 baisa for 1.234 rial', async () => {
        storage({ [QUEUE_KEY]: JSON.stringify([txn({ account_currency: 'OMR' })]) });
        const sb = makeSupabase();

        const result = await flushQueue(sb);

        expect(result).toMatchObject({ synced: 1, failed: 0, parked: 0 });
        expect(sb.rpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-omr', p_amount_minor: 1234 });
    });

    it('credits an OMR account 1234 baisa for 1.234 rial of income', async () => {
        storage({ [QUEUE_KEY]: JSON.stringify([txn({ amount: 1.234, type: 'income', account_currency: 'OMR' })]) });
        const sb = makeSupabase();

        await flushQueue(sb);

        expect(sb.rpc).toHaveBeenCalledWith('add_income_to_account', { p_account_id: 'acct-omr', p_amount_minor: 1234 });
    });

    it('settles a 2-decimal account exactly as before', async () => {
        storage({ [QUEUE_KEY]: JSON.stringify([txn({ amount: -20, bank_account_id: 'acct-gbp', account_currency: 'GBP' })]) });
        const sb = makeSupabase();

        await flushQueue(sb);

        expect(sb.rpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-gbp', p_amount_minor: 2000 });
    });

    it('keeps x100 for a row queued before the field existed (documented fallback)', async () => {
        storage({ [QUEUE_KEY]: JSON.stringify([txn({})]) });
        const sb = makeSupabase();

        await flushQueue(sb);

        expect(sb.rpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-omr', p_amount_minor: 123 });
    });

    it('settles in the account currency on the dedup (23505) path too', async () => {
        storage({ [QUEUE_KEY]: JSON.stringify([txn({ account_currency: 'OMR' })]) });
        const sb = makeSupabase();
        sb.insert.mockResolvedValue({ error: { code: '23505', message: 'duplicate key value violates unique constraint "idx_transactions_user_external_id"' } });

        const result = await flushQueue(sb);

        expect(result).toMatchObject({ synced: 1 });
        expect(sb.rpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-omr', p_amount_minor: 1234 });
    });

    it('never sends the account currency to the transactions insert (it is queue-only)', async () => {
        storage({ [QUEUE_KEY]: JSON.stringify([txn({ account_currency: 'OMR', currency_code: 'OMR' })]) });
        const sb = makeSupabase();

        await flushQueue(sb);

        const payload = sb.insert.mock.calls[0][0];
        expect(payload).not.toHaveProperty('account_currency');
        // The wallet currency keeps its own column.
        expect(payload).toMatchObject({ currency_code: 'OMR', bank_account_id: 'acct-omr' });
    });
});
