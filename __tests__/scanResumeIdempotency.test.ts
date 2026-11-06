/**
 * A review resumed after the app died mid-save must not save rows twice (catch-up pilot). Each kept row carries an opKey
 * minted once; the idempotency key sent to the server derives from it, so the second process re-sends the SAME
 * external_id and the unique index dedupes rows that had already landed. A row with no opKey keeps minting per save
 * (flag-off behaviour). The kept review also loses a row the moment it lands.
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
const mockGetManualWalletBalance = jest.fn();
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: (...a: unknown[]) => mockGetManualWalletBalance(...a) }));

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

const OP_A = '11111111-1111-4111-8111-111111111111';
const OP_B = '22222222-2222-4222-8222-222222222222';
const sentIds = () => mockInsert.mock.calls.map((c) => c[0].external_id as string);

describe('a resumed review re-sends the same idempotency keys', () => {
    it('two saves of the same kept rows (a new process each time) send identical external_ids', async () => {
        insertResolves({ data: { id: 't1' }, error: null });
        const rows = [row({ id: 'scan-0-a', opKey: OP_A }), row({ id: 'scan-1-b', merchant: 'Pret', opKey: OP_B })];
        await applyScannedTransactions(USER, rows, '£', 'GBP', { handledIds: new Set() });
        const first = sentIds();
        mockInsert.mockClear();
        // The app died: the in-memory handled set is gone, the draft still holds both rows.
        await applyScannedTransactions(USER, rows, '£', 'GBP', { handledIds: new Set() });
        expect(sentIds()).toEqual(first);
        expect(first).toEqual([`local:${OP_A}`, `local:${OP_B}`]);
    });

    it('the second save of a row that had landed hits the unique index and is queued for the dedupe path, not inserted again', async () => {
        mockInsert.mockReturnValue({ select: () => ({ single: () => Promise.resolve({
            data: null,
            error: { code: '23505', message: 'duplicate key value violates unique constraint "idx_transactions_user_external_id"' },
        }) }) });
        const handled = new Set<string>();
        const result = await applyScannedTransactions(USER, [row({ opKey: OP_A })], '£', 'GBP', { handledIds: handled });
        expect(result).toMatchObject({ inserted: 0, queued: 1, failed: 0 });
        expect(mockEnqueue.mock.calls[0][0].localId).toBe(`local:${OP_A}`);
    });

    it('with an admission the keys registered up front are the stable ones too', async () => {
        insertResolves({ data: { id: 't1' }, error: null });
        await applyScannedTransactions(USER, [row({ opKey: OP_A })], '£', 'GBP', { handledIds: new Set(), accessAdmissionId: 'adm-1' });
        expect(sentIds()).toEqual([`local:${OP_A}`]);
    });

    it('offline: the queued copy carries the stable key', async () => {
        await applyScannedTransactions(USER, [row({ opKey: OP_A })], '£', 'GBP', { handledIds: new Set(), offline: true });
        expect(mockEnqueue.mock.calls[0][0].localId).toBe(`local:${OP_A}`);
    });

    it('flag-off rows have no opKey: a fresh key every save, exactly as before', async () => {
        insertResolves({ data: { id: 't1' }, error: null });
        const rows = [row({ id: 'scan-0-a' })];
        await applyScannedTransactions(USER, rows, '£', 'GBP', { handledIds: new Set() });
        await applyScannedTransactions(USER, rows, '£', 'GBP', { handledIds: new Set() });
        const [a, b] = sentIds();
        expect(a).toMatch(/^local:/);
        expect(a).not.toBe(b);
    });
});

describe('the kept review is updated as rows land', () => {
    it('onRowHandled fires for each row as it becomes durable, before the next row is attempted', async () => {
        const order: string[] = [];
        mockInsert.mockImplementation(() => {
            order.push('insert');
            return { select: () => ({ single: () => Promise.resolve({ data: { id: 'x' }, error: null }) }) };
        });
        await applyScannedTransactions(
            USER,
            [row({ id: 'r1' }), row({ id: 'r2', merchant: 'Pret' }), row({ id: 'r3', merchant: 'Boots' })],
            '£', 'GBP',
            { handledIds: new Set(), onRowHandled: (id) => order.push(`handled:${id}`) },
        );
        expect(order).toEqual(['insert', 'handled:r1', 'insert', 'handled:r2', 'insert', 'handled:r3']);
    });

    it('a queued (offline or rejected) row counts as landed; a row that could not be stored does not', async () => {
        const landed: string[] = [];
        mockEnqueue.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('disk full'));
        await applyScannedTransactions(
            USER, [row({ id: 'q1' }), row({ id: 'q2', merchant: 'Pret' })], '£', 'GBP',
            { handledIds: new Set(), offline: true, onRowHandled: (id) => landed.push(id) },
        );
        expect(landed).toEqual(['q1']);
    });

    it('a listener that throws never fails the save', async () => {
        insertResolves({ data: { id: 'x' }, error: null });
        const result = await applyScannedTransactions(USER, [row()], '£', 'GBP', {
            handledIds: new Set(), onRowHandled: () => { throw new Error('storage down'); },
        });
        expect(result.inserted).toBe(1);
    });
});

describe('the scanner screen', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'app/scan-expenses.tsx'), 'utf8') as string;

    it('mints an opKey and drops landed rows from the draft only with the pilot on (catchUpUserId)', () => {
        expect(source).toMatch(/\.\.\.\(catchUpUserId \? \{ opKey: uuidv4\(\) \} : \{\}\)/);
        expect(source).toMatch(/\.\.\.\(catchUpUserId \? \{\s*onRowHandled:/);
    });

    it('a draft row from before the fix gets an opKey on resume', () => {
        expect(source).toMatch(/row\.opKey \? row : \{ \.\.\.row, opKey: uuidv4\(\) \}/);
    });
});
