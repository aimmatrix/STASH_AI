/**
 * lib/scanTransactions.ts + lib/scanRequest.ts: the request contract of the
 * screenshot scan (gemini-proxy `scan_transactions`) for the three-free-scans
 * change.
 *   - one uuid v4 request id per logical attempt; a retry of the SAME images
 *     reuses it, a new pick mints a new one;
 *   - a free account's 200 carries `free_scan`, parsed (never invented);
 *   - 402 = exhausted, 409 free_scan_pending = pending (not a paywall),
 *     409 scan_request_conflict = re-mint and retry ONCE, then give up.
 */
const mockInvoke = jest.fn();

jest.mock('../lib/gemini_v2', () => ({ invokeGeminiProxyRaw: (...a: unknown[]) => mockInvoke(...a) }));
jest.mock('../lib/supabase', () => {
    const chain: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'gte', 'order']) chain[m] = () => chain;
    chain.limit = async () => ({ data: [], error: null });
    return { supabase: { from: () => chain } };
});
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn(), deleteAsync: jest.fn(), cacheDirectory: 'file:///c/', EncodingType: { Base64: 'base64' } }));
jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined),
}));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn(async () => ({ isConnected: true })), addEventListener: jest.fn(() => () => {}) }));
jest.mock('../lib/offlineQueue', () => ({ enqueue: jest.fn(), flushQueueSafe: jest.fn(), isPermanentFailure: jest.fn(() => false) }));
jest.mock('../lib/analytics', () => ({ Analytics: { transactionLogged: jest.fn() }, markActivatedOnce: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: jest.fn() }));
jest.mock('../lib/cache/persistentCache', () => ({ buildKey: jest.fn(() => 'k'), invalidate: jest.fn() }));
jest.mock('../lib/subscriptionBilling', () => ({ advanceSubscriptionIfMatch: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundupBatch: jest.fn() }));
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: jest.fn().mockResolvedValue(100) }));

import { scanTransactionScreenshotsWithBalance, type PickedScreenshot } from '../lib/scanTransactions';
import { classifyScanGateError, mintScanRequestId, parseFreeScanInfo } from '../lib/scanRequest';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const IMAGES: PickedScreenshot[] = [{ uri: 'file:///c/a.jpg', base64: 'AAAA', mimeType: 'image/jpeg' }];
const REPLY = JSON.stringify({
    transactions: [{ merchant: 'Pret', amount: 3.2, direction: 'expense', date: '2026-10-14', category: 'Food', confidence: 0.9 }],
});
const ok = (extra: Record<string, unknown> = {}) => ({ result: REPLY, data: { result: REPLY, ...extra } });
const payloadOf = (call: unknown[]) => call[1] as { scan_request_id: string; images: unknown[] };

beforeEach(() => {
    jest.clearAllMocks();
});

describe('request ids', () => {
    it('mints uuid v4 ids, all different', () => {
        const ids = new Set([mintScanRequestId(), mintScanRequestId(), mintScanRequestId()]);
        expect(ids.size).toBe(3);
        for (const id of ids) expect(id).toMatch(UUID_V4);
    });

    it('sends scan_transactions with a request id and reports the id it used', async () => {
        mockInvoke.mockResolvedValueOnce(ok());
        const out = await scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP');
        expect(mockInvoke).toHaveBeenCalledTimes(1);
        expect(mockInvoke.mock.calls[0][0]).toBe('scan_transactions');
        expect(payloadOf(mockInvoke.mock.calls[0]).scan_request_id).toMatch(UUID_V4);
        expect(out.requestId).toBe(payloadOf(mockInvoke.mock.calls[0]).scan_request_id);
        expect(out.rows).toHaveLength(1);
    });

    it('a retry of the same images reuses the id the caller holds', async () => {
        const requestId = mintScanRequestId();
        mockInvoke.mockRejectedValueOnce(new Error('Network request failed')).mockResolvedValueOnce(ok());
        await expect(scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP', { requestId })).rejects.toThrow('Network request failed');
        const out = await scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP', { requestId });
        expect(payloadOf(mockInvoke.mock.calls[0]).scan_request_id).toBe(requestId);
        expect(payloadOf(mockInvoke.mock.calls[1]).scan_request_id).toBe(requestId);
        expect(out.requestId).toBe(requestId);
    });

    it('a new pick (no id given) gets a new id', async () => {
        mockInvoke.mockResolvedValue(ok());
        await scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP');
        await scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP');
        expect(payloadOf(mockInvoke.mock.calls[0]).scan_request_id).not.toBe(payloadOf(mockInvoke.mock.calls[1]).scan_request_id);
    });

    it('a network failure is not retried automatically (the screen decides, with the same id)', async () => {
        mockInvoke.mockRejectedValueOnce(new Error('Network request failed'));
        await expect(scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP')).rejects.toThrow('Network request failed');
        expect(mockInvoke).toHaveBeenCalledTimes(1);
    });
});

describe('free_scan in the response', () => {
    it('is parsed for a free account', async () => {
        mockInvoke.mockResolvedValueOnce(ok({ free_scan: { remaining: 2, cap: 3, replay: false } }));
        const out = await scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP');
        expect(out.freeScan).toEqual({ remaining: 2, cap: 3, replay: false });
    });

    it('carries replay: true', async () => {
        mockInvoke.mockResolvedValueOnce(ok({ free_scan: { remaining: 2, cap: 3, replay: true } }));
        expect((await scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP')).freeScan?.replay).toBe(true);
    });

    it('is null for Pro and for an older server (never invented)', async () => {
        mockInvoke.mockResolvedValueOnce(ok());
        expect((await scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP')).freeScan).toBeNull();
    });

    it('also comes back when the scan found no rows (a refund)', async () => {
        mockInvoke.mockResolvedValueOnce({ result: '{"transactions":[]}', data: { free_scan: { remaining: 3, cap: 3, replay: false } } });
        const out = await scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP');
        expect(out.rows).toEqual([]);
        expect(out.freeScan).toEqual({ remaining: 3, cap: 3, replay: false });
    });

    it('parseFreeScanInfo: strings are numbers, remaining is clamped to the cap, junk is null', () => {
        expect(parseFreeScanInfo({ free_scan: { remaining: '1', cap: '3' } })).toEqual({ remaining: 1, cap: 3, replay: false });
        expect(parseFreeScanInfo({ free_scan: { remaining: 9, cap: 3 } })).toEqual({ remaining: 3, cap: 3, replay: false });
        expect(parseFreeScanInfo({ free_scan: { remaining: -1, cap: 3 } })).toEqual({ remaining: 0, cap: 3, replay: false });
        for (const junk of [null, undefined, {}, { free_scan: null }, { free_scan: { remaining: 'x', cap: 3 } }, { free_scan: { remaining: 1 } }, 'str']) {
            expect(parseFreeScanInfo(junk)).toBeNull();
        }
    });
});

describe('gate errors', () => {
    it('classifies 402, 409 pending and 409 conflict, and nothing else', () => {
        expect(classifyScanGateError(new Error('PRO_REQUIRED'))).toBe('exhausted');
        expect(classifyScanGateError(new Error('free_scan_pending'))).toBe('pending');
        expect(classifyScanGateError(new Error('scan_in_progress'))).toBe('pending');
        expect(classifyScanGateError(new Error('scan_request_conflict'))).toBe('conflict');
        for (const other of [new Error('RATE_LIMIT'), new Error('SERVICE_UNAVAILABLE'), new Error('Network request failed'), null, undefined, 42]) {
            expect(classifyScanGateError(other)).toBeNull();
        }
    });

    it('402 and 409 pending reach the caller as they are (no retry, no swallowing)', async () => {
        mockInvoke.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        await expect(scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP')).rejects.toThrow('PRO_REQUIRED');
        mockInvoke.mockRejectedValueOnce(new Error('free_scan_pending'));
        await expect(scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP')).rejects.toThrow('free_scan_pending');
        expect(mockInvoke).toHaveBeenCalledTimes(2);
    });
});

describe('request conflict', () => {
    it('re-mints a new id and retries ONCE, telling the caller the new id', async () => {
        const first = mintScanRequestId();
        const changed = jest.fn();
        mockInvoke.mockRejectedValueOnce(new Error('scan_request_conflict')).mockResolvedValueOnce(ok({ free_scan: { remaining: 1, cap: 3, replay: false } }));
        const out = await scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP', { requestId: first, onRequestIdChange: changed });
        expect(mockInvoke).toHaveBeenCalledTimes(2);
        const second = payloadOf(mockInvoke.mock.calls[1]).scan_request_id;
        expect(payloadOf(mockInvoke.mock.calls[0]).scan_request_id).toBe(first);
        expect(second).not.toBe(first);
        expect(second).toMatch(UUID_V4);
        expect(changed).toHaveBeenCalledWith(second);
        expect(out.requestId).toBe(second);
        expect(out.freeScan?.remaining).toBe(1);
    });

    it('a second conflict is not retried again: the error reaches the caller', async () => {
        mockInvoke.mockRejectedValue(new Error('scan_request_conflict'));
        await expect(scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP')).rejects.toThrow('scan_request_conflict');
        expect(mockInvoke).toHaveBeenCalledTimes(2);
    });

    it('a different error on the retry reaches the caller as is', async () => {
        mockInvoke.mockRejectedValueOnce(new Error('scan_request_conflict')).mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        await expect(scanTransactionScreenshotsWithBalance('u1', IMAGES, 'GBP')).rejects.toThrow('PRO_REQUIRED');
        expect(mockInvoke).toHaveBeenCalledTimes(2);
    });
});
