/**
 * lib/scanTransactions.ts applyScannedTransactions, analytics schema 2
 * (final_design.md §A.4, §D.3, package E2):
 *   - `transaction_logged` fires once per row inserted on the server (never for
 *     a queued or refused row), now with the journey, direction, ISO currency
 *     and `persistence:'server_confirmed'`; a retry with `handledIds` sends it
 *     only for the rows that are left;
 *   - a queued row carries `analytics` meta (local key, journey, origin, method)
 *     that never reaches a server insert;
 *   - the post-save flush is labelled `scanner_post_save`;
 *   - the optional `analytics.progress` record stays level with the call's own
 *     counts, including when the save throws part-way;
 *   - analytics that throws (the builder, `posthog.capture`, `randomUUID`)
 *     changes no insert, RPC, queue row or return value.
 * Also scanTransactionScreenshotsWithBalance's analytics fields: the reply's
 * shape and the invalid rows dropped, left out when the parser's row cap cut
 * the list short.
 */
const mockInsert = jest.fn();
const mockRpc = jest.fn();
const mockDelete = jest.fn();
const mockEnqueue = jest.fn();
const mockFlushQueueSafe = jest.fn();
let mockUuidThrows = false;
let mockMintCount = 0;
let mockMintThrowsAt: number | null = null;

// Inline: jest.mock factories run before this file's own consts are set.
jest.mock('../lib/posthog', () => ({
    posthog: { capture: jest.fn(), ready: jest.fn(() => Promise.resolve()), getDistinctId: jest.fn(() => 'user-1') },
}));
jest.mock('expo-crypto', () => ({
    randomUUID: () => {
        if (mockUuidThrows) throw new Error('no crypto');
        return jest.requireActual('crypto').randomUUID();
    },
}));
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
    __esModule: true,
    default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}), removeItem: jest.fn(async () => {}) },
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
jest.mock('../lib/txnIdempotency', () => {
    const actual = jest.requireActual('../lib/txnIdempotency');
    return {
        ...actual,
        // Deterministic keys, so two runs can be compared call for call.
        mintTxnExternalId: () => {
            mockMintCount += 1;
            if (mockMintThrowsAt !== null && mockMintCount === mockMintThrowsAt) throw new Error('mint failed');
            return `local:00000000-0000-4000-8000-${String(mockMintCount).padStart(12, '0')}`;
        },
    };
});
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn(), EncodingType: { Base64: 'base64' } }));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: jest.fn() }));
jest.mock('../lib/cache/persistentCache', () => ({ buildKey: jest.fn(() => 'k'), invalidate: jest.fn() }));
jest.mock('../lib/gemini_v2', () => ({ invokeGeminiProxyRaw: jest.fn() }));
jest.mock('../lib/subscriptionBilling', () => ({ advanceSubscriptionIfMatch: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundupBatch: jest.fn() }));
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: jest.fn(async () => 100) }));

import { Analytics } from '../lib/analytics';
import { getPolicyViolations, isUuid, resetPolicyViolations } from '../lib/analyticsPolicy';
import { invokeGeminiProxyRaw } from '../lib/gemini_v2';
import { SCAN_MAX_ROWS } from '../lib/scanParsing';
import {
    applyScannedTransactions, scanTransactionScreenshotsWithBalance, type ApplyProgress, type ApplyRow,
} from '../lib/scanTransactions';

const mockPosthog = (jest.requireMock('../lib/posthog') as { posthog: { capture: jest.Mock } }).posthog;
const USER = 'user-1';
const JID = '3f0c8a52-5d1e-4c9b-9f3a-2b7e6d4c1a90';
const ANALYTICS = { journeyId: JID, inputMethod: 'screenshot_scan' as const };

function row(id: string, over: Partial<ApplyRow> = {}): ApplyRow {
    return {
        id,
        merchant: `Shop ${id}`,
        amount: 12.5,
        direction: 'expense',
        dateISO: '2026-10-11',
        category: 'Food',
        confidence: 0.9,
        duplicate: false,
        duplicateReason: null,
        similarTo: null,
        isSubscription: false,
        suggestedCycle: null,
        bankAccountId: null,
        ...over,
    } as ApplyRow;
}

type InsertResult = { data: { id: string } | null; error: unknown } | Error;
/** Each insert in turn resolves to the next result (an Error rejects, like a dropped connection). */
function insertsResolve(...results: InsertResult[]) {
    let i = 0;
    mockInsert.mockImplementation(() => {
        const r = results[Math.min(i, results.length - 1)];
        i += 1;
        return { select: () => ({ single: () => (r instanceof Error ? Promise.reject(r) : Promise.resolve(r)) }) };
    });
}
const ok = (id: string) => ({ data: { id }, error: null });
const rejected = { data: null, error: { code: '23514', message: 'violates check constraint' } };
const duplicate = { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "idx_transactions_user_external_id"' } };

const loggedEvents = () => mockPosthog.capture.mock.calls.filter(([name]) => name === 'transaction_logged').map(([, p]) => p);

afterEach(() => {
    jest.restoreAllMocks();
});

beforeEach(() => {
    mockInsert.mockReset();
    mockRpc.mockReset().mockResolvedValue({ data: 88, error: null });
    mockDelete.mockReset().mockReturnValue({ eq: () => ({ eq: () => Promise.resolve({ error: null }) }) });
    mockEnqueue.mockReset().mockResolvedValue(undefined);
    mockFlushQueueSafe.mockReset().mockResolvedValue({ synced: 0, failed: 0, parked: 0, started: true });
    mockPosthog.capture.mockReset();
    mockUuidThrows = false;
    mockMintCount = 0;
    mockMintThrowsAt = null;
    resetPolicyViolations();
});

describe('transaction_logged: once per row inserted on the server, with the schema-2 extras', () => {
    it('inserted rows only (a refused row is not logged); income keeps its direction', async () => {
        const spy = jest.spyOn(Analytics, 'transactionLogged');
        insertsResolve(ok('t1'), rejected, ok('t3'));
        const result = await applyScannedTransactions(
            USER,
            [row('a'), row('b'), row('c', { direction: 'income', amount: 40, category: 'Other' })],
            '£',
            'GBP',
            { analytics: ANALYTICS },
        );

        expect(result).toMatchObject({ inserted: 2, queued: 0, rejected: 1, failed: 0 });
        expect(spy).toHaveBeenCalledTimes(2);
        expect(spy.mock.calls[0]).toEqual([
            { category: 'Food', amount: 12.5, currency: '£' },
            { journey_id: JID, direction: 'expense', currency_iso: 'GBP', persistence: 'server_confirmed' },
        ]);
        expect(spy.mock.calls[1]).toEqual([
            { category: 'Other', amount: 40, currency: '£' },
            { journey_id: JID, direction: 'income', currency_iso: 'GBP', persistence: 'server_confirmed' },
        ]);
        // What actually leaves: bands and enums, never the amount or merchant.
        const sent = loggedEvents();
        expect(sent).toHaveLength(2);
        expect(sent[0]).toMatchObject({ category: 'Food', amount_band: '10-50', currency: '£', journey_id: JID, direction: 'expense', currency_iso: 'GBP', persistence: 'server_confirmed' });
        expect(sent[1]).toMatchObject({ direction: 'income', journey_id: JID });
        for (const p of sent) {
            expect(p).not.toHaveProperty('surface');
            expect(JSON.stringify(p)).not.toMatch(/Shop|12\.5|40/);
        }
        expect(getPolicyViolations().filter((v) => v.event === 'transaction_logged')).toEqual([]);
    });

    it('a queued (offline) row is never logged', async () => {
        const spy = jest.spyOn(Analytics, 'transactionLogged');
        const result = await applyScannedTransactions(USER, [row('a'), row('b')], '£', 'GBP', { offline: true, analytics: ANALYTICS });
        expect(result).toMatchObject({ inserted: 0, queued: 2 });
        expect(spy).not.toHaveBeenCalled();
        expect(mockInsert).not.toHaveBeenCalled();
    });

    it('a retry with handledIds logs only the rows that are left: 5 distinct rows over 2 tries = 5 events', async () => {
        const spy = jest.spyOn(Analytics, 'transactionLogged');
        const rows = ['r1', 'r2', 'r3', 'r4', 'r5'].map((id) => row(id));
        const handled = new Set<string>();
        insertsResolve(ok('t'));
        // The 4th row's key cannot be minted: the save throws after 3 rows landed.
        mockMintThrowsAt = 4;
        await expect(applyScannedTransactions(USER, rows, '£', 'GBP', { handledIds: handled, analytics: ANALYTICS }))
            .rejects.toThrow('mint failed');
        expect([...handled]).toEqual(['r1', 'r2', 'r3']);
        expect(spy).toHaveBeenCalledTimes(3);

        mockMintThrowsAt = null;
        const retry = await applyScannedTransactions(USER, rows, '£', 'GBP', { handledIds: handled, analytics: ANALYTICS });
        expect(retry.inserted).toBe(2);
        expect(spy).toHaveBeenCalledTimes(5);
        expect(mockInsert).toHaveBeenCalledTimes(5);
        expect(loggedEvents()).toHaveLength(5);
    });

    it("the no-op journey's '' id sends no journey_id", async () => {
        const spy = jest.spyOn(Analytics, 'transactionLogged');
        insertsResolve(ok('t1'));
        await applyScannedTransactions(USER, [row('a')], '£', 'GBP', { analytics: { journeyId: '', inputMethod: 'screenshot_scan' } });
        expect(spy.mock.calls[0][1]).toEqual({ journey_id: undefined, direction: 'expense', currency_iso: 'GBP', persistence: 'server_confirmed' });
        expect(loggedEvents()[0]).not.toHaveProperty('journey_id');
    });
});

describe('queued rows carry analytics meta that never reaches the server', () => {
    const meta = (call: number) => mockEnqueue.mock.calls[call][0].analytics;

    it('offline: scanner_offline, with the journey and the method', async () => {
        await applyScannedTransactions(USER, [row('a'), row('b')], '£', 'GBP', { offline: true, analytics: ANALYTICS });
        expect(mockEnqueue).toHaveBeenCalledTimes(2);
        for (const call of [0, 1]) {
            expect(meta(call)).toEqual({ qk: expect.any(String), jid: JID, origin: 'scanner_offline', input_method: 'screenshot_scan' });
            expect(isUuid(meta(call).qk)).toBe(true);
        }
        expect(meta(0).qk).not.toBe(meta(1).qk);
    });

    it('a refused row is scanner_rejected; a dropped connection and an "already there" reply are scanner_retry', async () => {
        insertsResolve(rejected, new TypeError('Network request failed'), duplicate);
        const result = await applyScannedTransactions(USER, [row('a'), row('b'), row('c')], '£', 'GBP', { analytics: ANALYTICS });
        expect(result).toMatchObject({ inserted: 0, queued: 2, rejected: 1 });
        expect([0, 1, 2].map((c) => meta(c).origin)).toEqual(['scanner_rejected', 'scanner_retry', 'scanner_retry']);
        // The meta rides on the queue row only: no insert ever carries it.
        for (const [payload] of mockInsert.mock.calls) {
            expect(payload).not.toHaveProperty('analytics');
            expect(JSON.stringify(payload)).not.toContain(JID);
            expect(JSON.stringify(payload)).not.toContain('qk');
        }
    });

    it('without a journey the meta still has its key and origin', async () => {
        await applyScannedTransactions(USER, [row('a')], '£', 'GBP', { offline: true });
        expect(meta(0)).toEqual({ qk: expect.any(String), origin: 'scanner_offline', input_method: 'screenshot_scan' });
    });

    it('no uuid (randomUUID throws): the row is queued exactly as before, without meta', async () => {
        mockUuidThrows = true;
        const result = await applyScannedTransactions(USER, [row('a')], '£', 'GBP', { offline: true, analytics: ANALYTICS });
        expect(result.queued).toBe(1);
        expect(mockEnqueue.mock.calls[0][0]).not.toHaveProperty('analytics');
        expect(mockEnqueue.mock.calls[0][0]).toMatchObject({ merchant: 'Shop a', amount: -12.5, source: 'statement_scan' });
    });
});

it('the post-save flush is labelled scanner_post_save', async () => {
    insertsResolve(rejected);
    await applyScannedTransactions(USER, [row('a')], '£', 'GBP', { analytics: ANALYTICS });
    expect(mockFlushQueueSafe).toHaveBeenCalledTimes(1);
    expect(mockFlushQueueSafe).toHaveBeenCalledWith(expect.anything(), undefined, { trigger: 'scanner_post_save' });
});

describe('analytics.progress: the counts so far, even when the save throws', () => {
    const fresh = (): ApplyProgress => ({ inserted: 0, queued: 0, rejected: 0, failed: 0 });

    it('matches the returned counts row for row (inserted, queued, refused, not stored)', async () => {
        insertsResolve(ok('t1'), rejected, new TypeError('Network request failed'), ok('t4'));
        mockEnqueue.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('disk full'));
        const progress = fresh();
        const result = await applyScannedTransactions(
            USER, [row('a'), row('b'), row('c'), row('d')], '£', 'GBP', { analytics: { ...ANALYTICS, progress } },
        );
        expect(result).toMatchObject({ inserted: 2, queued: 0, rejected: 1, failed: 1 });
        expect(progress).toEqual({ inserted: 2, queued: 0, rejected: 1, failed: 1 });
    });

    it('a save that throws part-way leaves the rows it had already inserted counted', async () => {
        insertsResolve(ok('t'));
        mockMintThrowsAt = 3;
        const progress = fresh();
        await expect(applyScannedTransactions(
            USER, [row('a'), row('b'), row('c')], '£', 'GBP', { handledIds: new Set(), analytics: { ...ANALYTICS, progress } },
        )).rejects.toThrow('mint failed');
        expect(progress).toEqual({ inserted: 2, queued: 0, rejected: 0, failed: 0 });
    });

    it('a record that cannot be written to changes nothing on the save path', async () => {
        insertsResolve(ok('t1'), ok('t2'));
        const frozen = Object.freeze(fresh());
        const result = await applyScannedTransactions(
            USER, [row('a'), row('b')], '£', 'GBP', { analytics: { ...ANALYTICS, progress: frozen } },
        );
        expect(result).toMatchObject({ inserted: 2, queued: 0, rejected: 0, failed: 0 });
        expect(frozen).toEqual(fresh());
    });
});

describe('scanTransactionScreenshotsWithBalance: response shape and dropped invalid rows', () => {
    const SHOT = { uri: 'file:///cache/shot.png', base64: 'AAAA', mimeType: 'image/png' };
    const reply = (n: number, invalid = 0) => JSON.stringify({
        transactions: [
            ...Array.from({ length: n }, (_v, i) => ({ merchant: `Shop ${i}`, amount: 1 + i, date: '2026-10-01', category: 'Food' })),
            ...Array.from({ length: invalid }, () => ({ merchant: '', amount: 3 })),
        ],
    });
    const scan = async (raw: string) => {
        (invokeGeminiProxyRaw as jest.Mock).mockResolvedValueOnce({ result: raw, data: {} });
        return scanTransactionScreenshotsWithBalance(USER, [SHOT], 'GBP');
    };

    it('counts the invalid rows the parser dropped', async () => {
        const outcome = await scan(reply(3, 2));
        expect(outcome.rows).toHaveLength(3);
        expect(outcome).toMatchObject({ responseShape: 'list', droppedInvalid: 2 });
    });

    it('at the row cap the rest of the list was never read: the count is left out, not over-counted', async () => {
        const outcome = await scan(reply(SCAN_MAX_ROWS + 15));
        expect(outcome.rows).toHaveLength(SCAN_MAX_ROWS);
        expect(outcome.responseShape).toBe('list');
        expect(outcome).not.toHaveProperty('droppedInvalid');
    });

    it('exactly at the cap with nothing left over: zero dropped', async () => {
        const outcome = await scan(reply(SCAN_MAX_ROWS));
        expect(outcome.rows).toHaveLength(SCAN_MAX_ROWS);
        expect(outcome).toMatchObject({ responseShape: 'list', droppedInvalid: 0 });
    });

    it('no list in the reply: its shape, and no count', async () => {
        const outcome = await scan('Sorry, I could not read that.');
        expect(outcome).toEqual({
            rows: [], balance: null, freeScan: null, requestId: expect.any(String), responseShape: 'unparseable',
        });
    });
});

describe('analytics that throws changes nothing on the save path', () => {
    /** One save of a mixed batch: wallet row, account row, refused row, dropped row. */
    async function runBatch() {
        insertsResolve(ok('t1'), ok('t2'), rejected, new TypeError('Network request failed'));
        const handled = new Set<string>();
        const result = await applyScannedTransactions(
            USER,
            [row('a'), row('b', { bankAccountId: 'acct-1', direction: 'income' }), row('c'), row('d')],
            '£',
            'GBP',
            { handledIds: handled, analytics: ANALYTICS },
        );
        const strip = (txn: Record<string, unknown>) => {
            const { analytics: _a, queued_at: _q, ...rest } = txn;
            return rest;
        };
        return {
            result,
            handled: [...handled],
            inserts: mockInsert.mock.calls.map(([p]) => p),
            rpcs: mockRpc.mock.calls,
            queue: mockEnqueue.mock.calls.map(([t]) => strip(t)),
            flushes: mockFlushQueueSafe.mock.calls.length,
        };
    }

    function resetCalls() {
        mockInsert.mockClear();
        mockRpc.mockClear();
        mockEnqueue.mockClear();
        mockFlushQueueSafe.mockClear();
        mockPosthog.capture.mockReset();
        mockMintCount = 0;
    }

    it('posthog.capture, the transactionLogged builder and randomUUID throwing: identical inserts, RPCs, queue and result', async () => {
        const baseline = await runBatch();
        expect(baseline.result).toMatchObject({ inserted: 2, queued: 1, rejected: 1 });

        resetCalls();
        mockPosthog.capture.mockImplementation(() => { throw new Error('capture down'); });
        expect(await runBatch()).toEqual(baseline);
        expect(mockPosthog.capture).toHaveBeenCalled();

        resetCalls();
        const builder = jest.spyOn(Analytics, 'transactionLogged').mockImplementation(() => { throw new Error('builder down'); });
        expect(await runBatch()).toEqual(baseline);
        expect(builder).toHaveBeenCalledTimes(2);

        resetCalls();
        mockUuidThrows = true;
        expect(await runBatch()).toEqual(baseline);
        expect(mockEnqueue.mock.calls.every(([t]) => !('analytics' in t))).toBe(true);
    });
});
