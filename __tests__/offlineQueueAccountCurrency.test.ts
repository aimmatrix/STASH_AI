/**
 * A queued bank-account row is settled later, by the flush, with no account
 * picker to ask. The balance RPC amount is in the ACCOUNT's minor units
 * (OMR: 1000 baisa per rial), so the queued item carries `account_currency`.
 * Rows queued before the field existed have none: the flush asks the account for its
 * currency (never a guessed x100, which would drift an OMR balance 10x for good) and
 * leaves the row queued, moving nothing, when it cannot be read.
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
// The queue's analytics (offline_record_resolved) reach PostHog through lib/analytics: never the network here.
jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn() } }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: jest.fn() }));

const USER = 'user-1';
const QUEUE_KEY = '@stashai_offline_queue';

type AccountRead = { data: { currency: string | null } | null; error: { message: string } | null };

function makeSupabase(account: AccountRead | (() => Promise<AccountRead>) = { data: { currency: 'OMR' }, error: null }) {
    const rpc = jest.fn().mockResolvedValue({ error: null });
    const insert = jest.fn().mockResolvedValue({ error: null });
    const accountReads: string[] = [];
    return {
        rpc,
        insert,
        accountReads,
        auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: USER } } }) },
        from: jest.fn((table: string) => {
            if (table !== 'bank_accounts') return { insert };
            return {
                select: () => ({
                    eq: (_col: string, id: string) => ({
                        maybeSingle: async () => {
                            accountReads.push(id);
                            return typeof account === 'function' ? account() : account;
                        },
                    }),
                }),
            };
        }),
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

    describe('a row queued before account_currency existed', () => {
        it('looks the account up and settles an OMR account x1000 (1.234 rial = 1234 baisa)', async () => {
            storage({ [QUEUE_KEY]: JSON.stringify([txn({})]) });
            const sb = makeSupabase({ data: { currency: 'OMR' }, error: null });

            const result = await flushQueue(sb);

            expect(result).toMatchObject({ synced: 1, failed: 0, parked: 0 });
            expect(sb.accountReads).toEqual(['acct-omr']);
            expect(sb.rpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-omr', p_amount_minor: 1234 });
        });

        it('settles a GBP account exactly as before (x100)', async () => {
            storage({ [QUEUE_KEY]: JSON.stringify([txn({ amount: -20, bank_account_id: 'acct-gbp' })]) });
            const sb = makeSupabase({ data: { currency: 'GBP' }, error: null });

            const result = await flushQueue(sb);

            expect(result).toMatchObject({ synced: 1 });
            expect(sb.rpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-gbp', p_amount_minor: 2000 });
        });

        it('an account with no currency keeps the x100 every call site always used', async () => {
            storage({ [QUEUE_KEY]: JSON.stringify([txn({ amount: -20, bank_account_id: 'acct-x' })]) });
            const sb = makeSupabase({ data: { currency: null }, error: null });

            await flushQueue(sb);

            expect(sb.rpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-x', p_amount_minor: 2000 });
        });

        it('credits income the same way (x1000 for OMR)', async () => {
            storage({ [QUEUE_KEY]: JSON.stringify([txn({ amount: 1.234, type: 'income' })]) });
            const sb = makeSupabase({ data: { currency: 'OMR' }, error: null });

            await flushQueue(sb);

            expect(sb.rpc).toHaveBeenCalledWith('add_income_to_account', { p_account_id: 'acct-omr', p_amount_minor: 1234 });
        });

        it.each([
            ['the read returns an error', { data: null, error: { message: 'connection reset' } } as AccountRead],
            ['the account is not found', { data: null, error: null } as AccountRead],
        ])('when %s the row stays queued and NOTHING is settled at a guessed scale', async (_label, account) => {
            const store = storage({ [QUEUE_KEY]: JSON.stringify([txn({})]) });
            const sb = makeSupabase(account);

            const result = await flushQueue(sb);

            expect(result).toMatchObject({ synced: 0, failed: 1, parked: 0 });
            expect(sb.rpc).not.toHaveBeenCalled();
            const queued = JSON.parse(store[QUEUE_KEY] as string);
            expect(queued).toHaveLength(1);
            expect(queued[0]).toMatchObject({ localId: 'l1', attempts: 1 });
            expect(queued[0].settled).toBeUndefined();
        });

        it('when the read throws the row stays queued and nothing is settled', async () => {
            const store = storage({ [QUEUE_KEY]: JSON.stringify([txn({})]) });
            const sb = makeSupabase(async () => { throw new Error('network down'); });

            const result = await flushQueue(sb);

            expect(result).toMatchObject({ synced: 0, failed: 1 });
            expect(sb.rpc).not.toHaveBeenCalled();
            expect(JSON.parse(store[QUEUE_KEY] as string)).toHaveLength(1);
        });

        it('the retry settles it once the account can be read (the insert is already there: dedup path)', async () => {
            const store = storage({ [QUEUE_KEY]: JSON.stringify([txn({})]) });
            const down = makeSupabase({ data: null, error: { message: 'connection reset' } });
            await flushQueue(down);
            expect(down.rpc).not.toHaveBeenCalled();

            const up = makeSupabase({ data: { currency: 'OMR' }, error: null });
            up.insert.mockResolvedValue({ error: { code: '23505', message: 'duplicate key value violates unique constraint "idx_transactions_user_external_id"' } });
            const result = await flushQueue(up, undefined, { ignoreBackoff: true });

            expect(result).toMatchObject({ synced: 1, failed: 0 });
            expect(up.rpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-omr', p_amount_minor: 1234 });
            expect(JSON.parse(store[QUEUE_KEY] as string)).toHaveLength(0);
        });

        it('a row that already carries its account currency never asks', async () => {
            storage({ [QUEUE_KEY]: JSON.stringify([txn({ account_currency: 'OMR' })]) });
            const sb = makeSupabase({ data: { currency: 'GBP' }, error: null }); // would be wrong if it were read

            await flushQueue(sb);

            expect(sb.accountReads).toEqual([]);
            expect(sb.rpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-omr', p_amount_minor: 1234 });
        });

        it('a wallet row (no bank account) never asks either', async () => {
            storage({ [QUEUE_KEY]: JSON.stringify([txn({ bank_account_id: undefined })]) });
            const sb = makeSupabase();

            await flushQueue(sb);

            expect(sb.accountReads).toEqual([]);
        });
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
