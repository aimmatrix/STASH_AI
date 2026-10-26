/**
 * Regression for the 2026-09-12 scanner incident: every scanned row was
 * rejected by the DB (transactions_source_check, 23514) and the client counted
 * each one as "failed" with the reason thrown away. Now:
 *   - a rejected row is written to the offline queue with its source, account,
 *     type and date intact, and the server's reason + permanence are reported;
 *   - offline saves skip the network and queue everything;
 *   - income rows on a bank account credit it via add_income_to_account;
 *   - queued rows join handledIds so a screen retry never double-queues.
 */

const mockInsert = jest.fn();
const mockRpc = jest.fn();
const mockDelete = jest.fn();
const mockEnqueue = jest.fn();
const mockFlushQueueSafe = jest.fn();

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...a: unknown[]) => mockRpc(...a),
        from: jest.fn(() => ({
            insert: (...a: unknown[]) => mockInsert(...a),
            delete: (...a: unknown[]) => mockDelete(...a),
            update: jest.fn(() => ({ eq: jest.fn().mockResolvedValue({ error: null }) })),
        })),
    },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn(),
}));
jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: jest.fn(), fetch: jest.fn() },
}));
jest.mock('../lib/offlineQueue', () => {
    const actual = jest.requireActual('../lib/offlineQueue');
    return {
        ...actual,
        enqueue: (...a: unknown[]) => mockEnqueue(...a),
        flushQueueSafe: (...a: unknown[]) => mockFlushQueueSafe(...a),
    };
});
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn(), EncodingType: { Base64: 'base64' } }));
jest.mock('../lib/analytics', () => ({ Analytics: { transactionLogged: jest.fn() }, markActivatedOnce: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: jest.fn() }));
jest.mock('../lib/cache/persistentCache', () => ({ buildKey: jest.fn(() => 'k'), invalidate: jest.fn() }));
jest.mock('../lib/gemini_v2', () => ({ invokeGeminiProxy: jest.fn() }));
jest.mock('../lib/subscriptionBilling', () => ({ advanceSubscriptionIfMatch: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundupBatch: jest.fn() }));
const mockGetManualWalletBalance = jest.fn();
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: (...a: unknown[]) => mockGetManualWalletBalance(...a) }));

import { DeviceEventEmitter } from 'react-native';

import { DASHBOARD_INVALIDATE_EVENT } from '../lib/offlineEvents';
import { applyScannedTransactions, type ApplyRow } from '../lib/scanTransactions';

const USER = 'user-1';

function row(over: Partial<ApplyRow> = {}): ApplyRow {
    return {
        id: over.id ?? 'scan-0-tesco',
        merchant: 'Tesco',
        amount: 12.5,
        direction: 'expense',
        dateISO: '2026-09-11',
        category: 'Food',
        confidence: 0.9,
        duplicate: false,
        bankAccountId: null,
        ...over,
    } as ApplyRow;
}

/** `.insert(...).select('id').single()` resolves to `result`. */
function insertResolves(result: { data: { id: string } | null; error: unknown }) {
    mockInsert.mockReturnValue({ select: () => ({ single: () => Promise.resolve(result) }) });
}

function deleteChain() {
    const chain: any = {};
    chain.eq = jest.fn(() => chain);
    chain.then = (resolve: (v: unknown) => void) => Promise.resolve({ error: null }).then(resolve);
    mockDelete.mockReturnValue(chain);
}

beforeEach(() => {
    mockInsert.mockReset();
    mockRpc.mockReset().mockResolvedValue({ error: null });
    mockDelete.mockReset();
    mockGetManualWalletBalance.mockReset().mockResolvedValue(100);
    deleteChain();
    mockEnqueue.mockReset().mockResolvedValue(undefined);
    mockFlushQueueSafe.mockReset().mockResolvedValue({ synced: 0, failed: 0, parked: 0, started: true });
});

describe('applyScannedTransactions — rejected rows are kept, not dropped', () => {
    it('queues a row the DB rejects, keeps its source/account/type/date, and reports the reason as permanent', async () => {
        insertResolves({
            data: null,
            error: { code: '23514', message: 'new row for relation "transactions" violates check constraint "transactions_source_check"' },
        });
        const handled = new Set<string>();

        const result = await applyScannedTransactions(
            USER,
            [row({ bankAccountId: 'acct-1' })],
            '£',
            'GBP',
            { handledIds: handled },
        );

        expect(result).toMatchObject({ inserted: 0, queued: 0, rejected: 1, failed: 0 });
        // Plain-language reason, not the raw Postgres text.
        expect(result.lastError).toBe('the server did not accept the row format');
        expect(mockEnqueue).toHaveBeenCalledTimes(1);
        // Idempotency: the live insert carried an external_id and the queued
        // copy reuses it, so a lost response can never become a second row.
        const sentExternalId = mockInsert.mock.calls[0][0].external_id as string;
        expect(sentExternalId).toMatch(/^local:/);
        expect(mockEnqueue.mock.calls[0][0].localId).toBe(sentExternalId);
        expect(mockEnqueue.mock.calls[0][0]).toMatchObject({
            user_id: USER,
            amount: -12.5,
            merchant: 'Tesco',
            category: 'Food',
            type: 'expense',
            source: 'statement_scan',
            bank_account_id: 'acct-1',
            created_at: new Date('2026-09-11T12:00:00').toISOString(),
        });
        // Screen retry must skip it — it is already stored.
        expect(handled.has('scan-0-tesco')).toBe(true);
        // Online: kick a flush so the queue doesn't wait for a reconnect.
        expect(mockFlushQueueSafe).toHaveBeenCalledTimes(1);
    });

    it('a transport error (thrown insert) queues the row as transient, not permanent', async () => {
        mockInsert.mockReturnValue({ select: () => ({ single: () => Promise.reject(new TypeError('Network request failed')) }) });

        const result = await applyScannedTransactions(USER, [row()], '£');

        expect(result).toMatchObject({ inserted: 0, queued: 1, rejected: 0, lastError: null });
        expect(mockEnqueue).toHaveBeenCalledTimes(1);
    });

    it('a 23505 on the live insert (row landed on an earlier attempt) is handed to the queue, not counted twice', async () => {
        insertResolves({ data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "idx_transactions_user_external_id"' } });

        const result = await applyScannedTransactions(USER, [row({ bankAccountId: 'acct-1' })], '£');

        expect(result).toMatchObject({ inserted: 0, queued: 1, rejected: 0, walletDelta: 0 });
        expect(mockRpc).not.toHaveBeenCalled();
        expect(mockEnqueue).toHaveBeenCalledTimes(1);
    });

    it('offline: queues every row without touching the network and does not flush', async () => {
        const result = await applyScannedTransactions(
            USER,
            [row({ id: 'a' }), row({ id: 'b', direction: 'income', amount: 40 })],
            '£',
            'GBP',
            { offline: true },
        );

        expect(result).toMatchObject({ inserted: 0, queued: 2, rejected: 0, failed: 0, lastError: null, walletDelta: 0 });
        expect(mockInsert).not.toHaveBeenCalled();
        expect(mockFlushQueueSafe).not.toHaveBeenCalled();
        expect(mockEnqueue.mock.calls.map((c) => c[0].amount)).toEqual([-12.5, 40]);
    });

    it('two localIds for two queued rows are never equal (idempotency key must not collide)', async () => {
        await applyScannedTransactions(USER, [row({ id: 'a' }), row({ id: 'b' })], '£', 'GBP', { offline: true });
        const ids = mockEnqueue.mock.calls.map((c) => c[0].localId);
        expect(new Set(ids).size).toBe(2);
    });

    it('a row that cannot even be queued counts as failed', async () => {
        mockEnqueue.mockRejectedValue(new Error('disk full'));
        const result = await applyScannedTransactions(USER, [row()], '£', 'GBP', { offline: true });
        expect(result).toMatchObject({ queued: 0, failed: 1 });
    });
});

describe('applyScannedTransactions — money lands where the user said', () => {
    it('income on a bank account credits it via add_income_to_account (not the wallet)', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });

        const result = await applyScannedTransactions(
            USER,
            [row({ direction: 'income', amount: 250, bankAccountId: 'acct-1' })],
            '£',
        );

        expect(result).toMatchObject({ inserted: 1, queued: 0, walletDelta: 0 });
        expect(mockRpc).toHaveBeenCalledWith('add_income_to_account', { p_account_id: 'acct-1', p_amount_minor: 25000 });
        expect(mockInsert.mock.calls[0][0]).toMatchObject({ amount: 250, type: 'income', bank_account_id: 'acct-1', source: 'statement_scan' });
    });

    it('expense on a bank account debits it via apply_transaction_to_account', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        await applyScannedTransactions(USER, [row({ bankAccountId: 'acct-1' })], '£');
        expect(mockRpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-1', p_amount_minor: 1250 });
    });

    it('income with no account grows the wallet (negative walletDelta)', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        const result = await applyScannedTransactions(USER, [row({ direction: 'income', amount: 40 })], '£');
        expect(result).toMatchObject({ inserted: 1, walletDelta: -40 });
        // Only the wallet RPC — no account RPC for a wallet row.
        expect(mockRpc).toHaveBeenCalledTimes(1);
        expect(mockRpc).toHaveBeenCalledWith('adjust_wallet_balance', { p_user_id: USER, p_delta: 40 });
    });

    it('account RPC failure rolls the insert back and queues the row', async () => {
        insertResolves({ data: { id: 'tx-9' }, error: null });
        mockRpc.mockResolvedValue({ error: { code: 'P0001', message: 'Bank account not found' } });

        const result = await applyScannedTransactions(USER, [row({ bankAccountId: 'gone' })], '£');

        expect(result).toMatchObject({ inserted: 0, queued: 1, rejected: 0 });
        expect(mockDelete).toHaveBeenCalledTimes(1);
        expect(mockEnqueue.mock.calls[0][0]).toMatchObject({ bank_account_id: 'gone', source: 'statement_scan' });
    });

    it('a failed rollback still queues the row under the SAME external_id so the flush dedups instead of duplicating', async () => {
        insertResolves({ data: { id: 'tx-9' }, error: null });
        mockRpc.mockResolvedValue({ error: { code: 'P0001', message: 'Bank account not found' } });
        const chain: any = {};
        chain.eq = jest.fn(() => chain);
        chain.then = (resolve: (v: unknown) => void) => Promise.resolve({ error: { message: 'rls' } }).then(resolve);
        mockDelete.mockReturnValue(chain);

        const result = await applyScannedTransactions(USER, [row({ bankAccountId: 'acct-1' })], '£');

        expect(result).toMatchObject({ inserted: 0, queued: 1 });
        expect(mockEnqueue.mock.calls[0][0].localId).toBe(mockInsert.mock.calls[0][0].external_id);
    });
});

// The balance RPC amount is in the ACCOUNT's minor units (OMR: 1000 baisa per
// rial), not the wallet's. The screen hands over each account's currency; an
// account it cannot name scales x100, exactly as every row did before.
describe('applyScannedTransactions — the account currency scales the balance RPC', () => {
    const OMR = { 'acct-omr': 'OMR' };

    it('debits an OMR account 1234 baisa for a 1.234 rial expense', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });

        const result = await applyScannedTransactions(
            USER,
            [row({ amount: 1.234, bankAccountId: 'acct-omr' })],
            'OMR',
            'OMR',
            { accountCurrencies: OMR },
        );

        expect(result).toMatchObject({ inserted: 1, queued: 0 });
        expect(mockRpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-omr', p_amount_minor: 1234 });
    });

    it('credits an OMR account 1234 baisa for 1.234 rial of income', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });

        await applyScannedTransactions(
            USER,
            [row({ direction: 'income', amount: 1.234, bankAccountId: 'acct-omr' })],
            'OMR',
            'OMR',
            { accountCurrencies: OMR },
        );

        expect(mockRpc).toHaveBeenCalledWith('add_income_to_account', { p_account_id: 'acct-omr', p_amount_minor: 1234 });
    });

    it('scales each row by ITS account: one batch across an OMR and a GBP account', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });

        await applyScannedTransactions(
            USER,
            [
                row({ id: 'a', amount: 12.5, bankAccountId: 'acct-omr' }),
                row({ id: 'b', amount: 12.5, bankAccountId: 'acct-gbp' }),
            ],
            '£',
            'GBP',
            { accountCurrencies: { 'acct-omr': 'OMR', 'acct-gbp': 'GBP' } },
        );

        expect(mockRpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-omr', p_amount_minor: 12500 });
        expect(mockRpc).toHaveBeenCalledWith('apply_transaction_to_account', { p_account_id: 'acct-gbp', p_amount_minor: 1250 });
    });

    it('falls back to x100 when no currency map is given, or the account is not in it, or has none', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });

        await applyScannedTransactions(USER, [row({ amount: 1.234, bankAccountId: 'acct-omr' })], '£');
        await applyScannedTransactions(USER, [row({ amount: 1.234, bankAccountId: 'acct-omr' })], '£', 'GBP', { accountCurrencies: { other: 'OMR' } });
        await applyScannedTransactions(USER, [row({ amount: 1.234, bankAccountId: 'acct-omr' })], '£', 'GBP', { accountCurrencies: { 'acct-omr': null } });

        expect(mockRpc.mock.calls.map((c) => c[1].p_amount_minor)).toEqual([123, 123, 123]);
    });

    it('a row the account RPC rejects is queued WITH the account currency, so the flush settles it in baisa', async () => {
        insertResolves({ data: { id: 'tx-9' }, error: null });
        mockRpc.mockResolvedValue({ error: { code: 'PGRST301', message: 'JWT expired' } });

        await applyScannedTransactions(
            USER,
            [row({ amount: 1.234, bankAccountId: 'acct-omr' })],
            'OMR',
            'OMR',
            { accountCurrencies: OMR },
        );

        expect(mockEnqueue.mock.calls[0][0]).toMatchObject({ bank_account_id: 'acct-omr', account_currency: 'OMR', amount: -1.234 });
    });

    it('offline: the queued row carries the account currency; a wallet row carries none', async () => {
        await applyScannedTransactions(
            USER,
            [row({ id: 'a', amount: 1.234, bankAccountId: 'acct-omr' }), row({ id: 'b', amount: 1.234 })],
            'OMR',
            'OMR',
            { offline: true, accountCurrencies: OMR },
        );

        expect(mockEnqueue.mock.calls[0][0]).toMatchObject({ bank_account_id: 'acct-omr', account_currency: 'OMR' });
        expect(mockEnqueue.mock.calls[1][0]).not.toHaveProperty('account_currency');
        expect(mockEnqueue.mock.calls[1][0]).not.toHaveProperty('bank_account_id');
    });
});

describe('applyScannedTransactions — the wallet moves atomically and the result says so', () => {
    it('an expense calls adjust_wallet_balance with a NEGATIVE delta (no read-then-write)', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        mockRpc.mockResolvedValue({ data: 87.5, error: null });
        const result = await applyScannedTransactions(USER, [row()], '£');
        expect(mockRpc).toHaveBeenCalledWith('adjust_wallet_balance', { p_user_id: USER, p_delta: -12.5 });
        expect(mockGetManualWalletBalance).not.toHaveBeenCalled();
        expect(result).toMatchObject({ walletDelta: 12.5, walletBalanceAfter: 87.5, walletUpdateFailed: false });
    });

    it('income calls the RPC with a POSITIVE delta', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        mockRpc.mockResolvedValue({ data: 140, error: null });
        await applyScannedTransactions(USER, [row({ direction: 'income', amount: 40 })], '£');
        expect(mockRpc).toHaveBeenCalledWith('adjust_wallet_balance', { p_user_id: USER, p_delta: 40 });
    });

    it('an RPC error returned as a value (not thrown) sets walletUpdateFailed', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        mockRpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied' } });
        const result = await applyScannedTransactions(USER, [row()], '£');
        expect(result).toMatchObject({ inserted: 1, walletDelta: 12.5, walletBalanceAfter: null, walletUpdateFailed: true });
    });

    it('a thrown RPC also sets walletUpdateFailed', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        mockRpc.mockRejectedValue(new Error('network down'));
        const result = await applyScannedTransactions(USER, [row()], '£');
        expect(result).toMatchObject({ inserted: 1, walletBalanceAfter: null, walletUpdateFailed: true });
    });

    it.each([
        ['a scalar number', 87.5],
        ['a numeric string', '87.50'],
        ['an object', { new_wallet_balance: 87.5 }],
        ['an array of objects', [{ new_wallet_balance: '87.5' }]],
        ['an array of scalars', [87.5]],
    ])('reads the new balance from %s', async (_label, data) => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        mockRpc.mockResolvedValue({ data, error: null });
        const result = await applyScannedTransactions(USER, [row()], '£');
        expect(result.walletBalanceAfter).toBe(87.5);
        expect(result.walletUpdateFailed).toBe(false);
    });

    it('an unreadable RPC payload leaves the balance unknown but is not a failure', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        mockRpc.mockResolvedValue({ data: null, error: null });
        const result = await applyScannedTransactions(USER, [row()], '£');
        expect(result).toMatchObject({ walletBalanceAfter: null, walletUpdateFailed: false });
    });

    it('when the wallet does not move (account rows only) the balance is read fresh', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        const result = await applyScannedTransactions(USER, [row({ bankAccountId: 'acct-1' })], '£');
        expect(mockRpc).not.toHaveBeenCalledWith('adjust_wallet_balance', expect.anything());
        expect(result).toMatchObject({ walletDelta: 0, walletBalanceAfter: 100, walletUpdateFailed: false });
    });

    it('a failed fresh read is null, not a throw', async () => {
        mockGetManualWalletBalance.mockRejectedValue(new Error('boom'));
        insertResolves({ data: { id: 'tx-1' }, error: null });
        const result = await applyScannedTransactions(USER, [row({ bankAccountId: 'acct-1' })], '£');
        expect(result).toMatchObject({ walletBalanceAfter: null, walletUpdateFailed: false });
    });

    it('offline: balance unknown, no wallet read, no RPC', async () => {
        const result = await applyScannedTransactions(USER, [row()], '£', 'GBP', { offline: true });
        expect(mockGetManualWalletBalance).not.toHaveBeenCalled();
        expect(mockRpc).not.toHaveBeenCalled();
        expect(result).toMatchObject({ walletBalanceAfter: null, walletUpdateFailed: false });
    });
});

describe('applyScannedTransactions — the home dashboard hears about the save', () => {
    let invalidated: jest.Mock;
    let sub: { remove: () => void };
    beforeEach(() => {
        invalidated = jest.fn();
        sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, invalidated);
    });
    afterEach(() => sub.remove());

    it('fires once after rows are saved', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        await applyScannedTransactions(USER, [row({ id: 'a' }), row({ id: 'b', direction: 'income', amount: 40 })], '£');
        expect(invalidated).toHaveBeenCalledTimes(1);
        expect(invalidated).toHaveBeenCalledWith({ reason: 'statement-scan' });
    });

    it('fires when rows are queued offline', async () => {
        await applyScannedTransactions(USER, [row()], '£', 'GBP', { offline: true });
        expect(invalidated).toHaveBeenCalledTimes(1);
    });

    it('does not fire when every row was rejected or could not be stored', async () => {
        insertResolves({ data: null, error: { code: '23514', message: 'violates check constraint' } });
        await applyScannedTransactions(USER, [row()], '£');
        mockEnqueue.mockRejectedValue(new Error('disk full'));
        await applyScannedTransactions(USER, [row()], '£', 'GBP', { offline: true });
        expect(invalidated).not.toHaveBeenCalled();
    });
});

describe('applyScannedTransactions — history already in the balance (vNext first-use scan)', () => {
    it('saves confirmed history as statement_import with no wallet or account move; new rows move it as before', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        const old = row({ id: 'old', amount: 30, dateISO: '2026-10-20' });
        const fresh = row({ id: 'new', amount: 10, dateISO: '2026-10-24' });
        const result = await applyScannedTransactions(USER, [old, fresh], '£', 'GBP', { alreadyCountedIds: new Set(['old']) });
        expect(result).toMatchObject({ inserted: 2, alreadyCounted: 1, walletDelta: 10 });
        const [first, second] = mockInsert.mock.calls.map((c) => c[0] as Record<string, unknown>);
        expect(first).toMatchObject({ amount: -30, source: 'statement_import' });
        expect(second).toMatchObject({ amount: -10, source: 'statement_scan' });
        // One wallet move, for the new row only.
        expect(mockRpc).toHaveBeenCalledTimes(1);
        expect(mockRpc).toHaveBeenCalledWith('adjust_wallet_balance', { p_user_id: USER, p_delta: -10 });
    });

    it('history on a manual account moves no account either', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        const result = await applyScannedTransactions(USER, [row({ id: 'old', bankAccountId: 'acc-1' })], '£', 'GBP', { alreadyCountedIds: new Set(['old']) });
        expect(result).toMatchObject({ inserted: 1, alreadyCounted: 1, walletDelta: 0 });
        expect(mockRpc).not.toHaveBeenCalledWith('apply_transaction_to_account', expect.anything());
        expect(mockRpc).not.toHaveBeenCalledWith('adjust_wallet_balance', expect.anything());
    });

    it('offline history is queued to flush without a balance move', async () => {
        const result = await applyScannedTransactions(USER, [row({ id: 'old' }), row({ id: 'new' })], '£', 'GBP', { offline: true, alreadyCountedIds: new Set(['old']) });
        expect(result).toMatchObject({ queued: 2, alreadyCounted: 1 });
        const queued = mockEnqueue.mock.calls.map((c) => c[0] as Record<string, unknown>);
        expect(queued[0]).toMatchObject({ source: 'statement_import', skipWalletAdjust: true });
        expect(queued[1]).toMatchObject({ source: 'statement_scan' });
        expect(queued[1]).not.toHaveProperty('skipWalletAdjust');
    });

    it('without the option nothing changes', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        const result = await applyScannedTransactions(USER, [row({ amount: 12.5 })], '£');
        expect(result).toMatchObject({ inserted: 1, alreadyCounted: 0, walletDelta: 12.5 });
        expect(mockInsert.mock.calls[0][0]).toMatchObject({ source: 'statement_scan' });
    });
});

describe('applyScannedTransactions — seven-day access pilot scan admission (ACCEPTANCE A19)', () => {
    it('binds every reviewed row key to the scan admission BEFORE the first insert', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        await applyScannedTransactions(USER, [row({ id: 'a' }), row({ id: 'b', merchant: 'Boots' })], '£', 'GBP', { accessAdmissionId: 'adm-1' });
        const registerCall = mockRpc.mock.calls.findIndex(c => c[0] === 'register_admitted_writes');
        expect(registerCall).toBeGreaterThanOrEqual(0);
        const sentKeys = mockInsert.mock.calls.map(c => c[0].external_id);
        expect(mockRpc.mock.calls[registerCall][1]).toEqual({ p_admission: 'adm-1', p_external_ids: sentKeys });
        expect(mockRpc.mock.invocationCallOrder[registerCall]).toBeLessThan(mockInsert.mock.invocationCallOrder[0]);
    });

    it('no admission: nothing is registered; a refused row is kept on the phone carrying the admission when there is one', async () => {
        insertResolves({ data: { id: 'tx-1' }, error: null });
        await applyScannedTransactions(USER, [row()], '£', 'GBP', {});
        expect(mockRpc.mock.calls.some(c => c[0] === 'register_admitted_writes')).toBe(false);

        mockRpc.mockClear();
        insertResolves({ data: null, error: { code: 'PT402', message: 'access_required' } });
        await applyScannedTransactions(USER, [row({ id: 'late' })], '£', 'GBP', { accessAdmissionId: 'adm-2' });
        expect(mockEnqueue).toHaveBeenCalledWith(expect.objectContaining({ access_admission_id: 'adm-2', source: 'statement_scan' }));
    });

    it('offline: rows are only queued (with the admission), no network registration', async () => {
        await applyScannedTransactions(USER, [row({ id: 'off' })], '£', 'GBP', { offline: true, accessAdmissionId: 'adm-3' });
        expect(mockRpc.mock.calls.some(c => c[0] === 'register_admitted_writes')).toBe(false);
        expect(mockEnqueue).toHaveBeenCalledWith(expect.objectContaining({ access_admission_id: 'adm-3' }));
    });
});
