/**
 * __tests__/spendScan.test.ts
 *
 * The onboarding spend scan never opens a paywall and never keeps images:
 * every failure maps to one of four codes the screen turns into "Type it
 * instead" copy, only yesterday's and today's dated expenses come back for
 * review, and picker copies in the cache directory are deleted whatever
 * happened, including when the picker itself refuses a screenshot.
 *
 * Also covers the lib/scanTransactions pieces the spend scan stands on, run for
 * real: the permission-free picker and the scan's undated-row detection.
 */

const mockEnsureScanSession = jest.fn();
const mockPickWithStatus = jest.fn();
const mockScanDetailed = jest.fn();
const mockGetSession = jest.fn();
const mockDeleteAsync = jest.fn();
const mockReadAsString = jest.fn();
const mockRefreshAllowance = jest.fn();
const mockInvokeGemini = jest.fn();
const mockLaunchLibrary = jest.fn();
const mockRequestLibraryPermission = jest.fn();

jest.mock('../lib/plan/statementScan', () => ({
    ensureScanSession: (...a: unknown[]) => mockEnsureScanSession(...a),
}));
// The real module, with the two calls spendScan makes replaced; the cache
// cleanup stays real so the deletes below are the ones the app makes.
jest.mock('../lib/scanTransactions', () => ({
    ...jest.requireActual('../lib/scanTransactions'),
    pickTransactionScreenshotsWithStatus: (...a: unknown[]) => mockPickWithStatus(...a),
    scanTransactionScreenshotsDetailed: (...a: unknown[]) => mockScanDetailed(...a),
}));
jest.mock('../lib/scanAllowance', () => ({
    refreshScanAllowance: (...a: unknown[]) => mockRefreshAllowance(...a),
}));
jest.mock('../lib/supabase', () => {
    const history = {
        select: () => history, eq: () => history, gte: () => history, order: () => history,
        limit: async () => ({ data: [], error: null }),
    };
    return {
        supabase: {
            auth: { getSession: (...a: unknown[]) => mockGetSession(...a) },
            from: () => history,
        },
    };
});
jest.mock('expo-file-system/legacy', () => ({
    cacheDirectory: 'file:///app/Library/Caches/',
    deleteAsync: (...a: unknown[]) => mockDeleteAsync(...a),
    readAsStringAsync: (...a: unknown[]) => mockReadAsString(...a),
    EncodingType: { Base64: 'base64' },
}));
jest.mock('expo-image-picker', () => ({
    MediaTypeOptions: { Images: 'Images' },
    launchImageLibraryAsync: (...a: unknown[]) => mockLaunchLibrary(...a),
    requestMediaLibraryPermissionsAsync: (...a: unknown[]) => mockRequestLibraryPermission(...a),
}));
jest.mock('../lib/gemini_v2', () => ({ invokeGeminiProxy: (...a: unknown[]) => mockInvokeGemini(...a) }));
// lib/scanTransactions' own imports, as in applyScannedTransactions.test.ts.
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

import {
    mapScanError,
    pickSpendScreenshots,
    prepareSpendScan,
    scanSpendScreenshots,
} from '../lib/plan/spendScan';
import { StatementScanError } from '../components/onboarding/plan/types';
import type { ScannedTransaction } from '../lib/scanParsing';
import type { PickedScreenshot, ScreenshotScan } from '../lib/scanTransactions';

const actual = jest.requireActual('../lib/scanTransactions') as typeof import('../lib/scanTransactions');

const TODAY = '2026-09-23';
const CACHE = 'file:///app/Library/Caches/';

const image = (uri: string): PickedScreenshot => ({ uri, base64: 'AAAA', mimeType: 'image/jpeg' });
const IMAGES = [image(`${CACHE}ImagePicker/one.jpg`), image(`${CACHE}ImagePicker/two.jpg`), image('file:///var/photos/three.jpg')];

const row = (over: Partial<ScannedTransaction> = {}): ScannedTransaction => ({
    id: 'scan-0',
    merchant: 'Pret',
    amount: 3.2,
    direction: 'expense',
    dateISO: TODAY,
    category: 'Food',
    confidence: 0.9,
    duplicate: false,
    duplicateReason: null,
    isSubscription: false,
    suggestedCycle: null,
    ...over,
});

const scanned = (rows: ScannedTransaction[], undated: string[] = []): ScreenshotScan =>
    ({ rows, undatedIds: new Set(undated) });

/** An allowance read made after the scan started (fresh), or long before it (a stale cache). */
const allowance = (remaining: number, fresh = true) => ({
    remaining, cap: 1, fetchedAt: fresh ? new Date(Date.now() + 1000).toISOString() : '2026-09-01T00:00:00.000Z',
});

beforeEach(() => {
    jest.clearAllMocks();
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'anon-1' } } } });
    mockDeleteAsync.mockResolvedValue(undefined);
    mockRefreshAllowance.mockResolvedValue(null);
});

describe('prepareSpendScan', () => {
    it('is true once a session exists', async () => {
        mockEnsureScanSession.mockResolvedValue(undefined);
        expect(await prepareSpendScan()).toBe(true);
    });

    it('is false, never a throw, when the session cannot be made', async () => {
        mockEnsureScanSession.mockRejectedValue(new StatementScanError('auth', 'no session'));
        expect(await prepareSpendScan()).toBe(false);
    });
});

describe('pickSpendScreenshots', () => {
    it('passes picked images through', async () => {
        mockPickWithStatus.mockResolvedValue({ status: 'picked', images: IMAGES });
        expect(await pickSpendScreenshots()).toEqual({ kind: 'picked', images: IMAGES });
    });

    it('maps cancelled, an empty pick and a missing picker', async () => {
        mockPickWithStatus.mockResolvedValueOnce({ status: 'cancelled' });
        expect(await pickSpendScreenshots()).toEqual({ kind: 'cancelled' });
        mockPickWithStatus.mockResolvedValueOnce({ status: 'picked', images: [] });
        expect(await pickSpendScreenshots()).toEqual({ kind: 'cancelled' });
        mockPickWithStatus.mockResolvedValueOnce({ status: 'unavailable' });
        expect(await pickSpendScreenshots()).toEqual({ kind: 'unavailable' });
    });

    it('turns a read or size error into unreadable', async () => {
        mockPickWithStatus.mockRejectedValue(new Error('One of the screenshots is too large (max ~5MB each).'));
        expect(await pickSpendScreenshots()).toEqual({ kind: 'error', code: 'unreadable' });
    });

    it('an oversized screenshot leaves no copies behind (real picker)', async () => {
        mockPickWithStatus.mockImplementation(() => actual.pickTransactionScreenshotsWithStatus());
        mockLaunchLibrary.mockResolvedValue({ canceled: false, assets: [
            { uri: `${CACHE}ImagePicker/ok.jpg`, base64: 'AAAA' },
            { uri: `${CACHE}ImagePicker/huge.jpg`, base64: 'A'.repeat(7_000_001) },
        ] });
        expect(await pickSpendScreenshots()).toEqual({ kind: 'error', code: 'unreadable' });
        expect(mockDeleteAsync.mock.calls).toEqual([
            [`${CACHE}ImagePicker/ok.jpg`, { idempotent: true }],
            [`${CACHE}ImagePicker/huge.jpg`, { idempotent: true }],
        ]);
    });
});

describe('scanSpendScreenshots', () => {
    it("returns yesterday's and today's dated expenses, scanning with the session's id and the caller's today", async () => {
        mockScanDetailed.mockResolvedValue(scanned([
            row({ id: 'a' }),
            row({ id: 'b', dateISO: '2026-09-22', duplicate: true, duplicateReason: 'history' }),
            row({ id: 'c', dateISO: '2026-09-20' }),
            row({ id: 'd', direction: 'income' }),
            row({ id: 'e', merchant: 'Tesco' }),
        ], ['e']));
        const res = await scanSpendScreenshots(IMAGES, 'GBP', TODAY);
        // The model, the parser and the review window all use this `today`.
        expect(mockScanDetailed).toHaveBeenCalledWith('anon-1', IMAGES, 'GBP', TODAY);
        expect(res.kind).toBe('rows');
        // 'e' had no date on screen: the parser called it today, so it is not shown as today's.
        expect(res.kind === 'rows' && res.rows.map(r => r.id)).toEqual(['a', 'b']);
        expect(mockRefreshAllowance).not.toHaveBeenCalled();
    });

    it('only undated rows is empty, not a list of made-up "today" spends', async () => {
        mockScanDetailed.mockResolvedValue(scanned([row({ id: 'x' }), row({ id: 'y', merchant: 'Uber' })], ['x', 'y']));
        mockRefreshAllowance.mockResolvedValue(allowance(0));
        expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'empty', consumed: true });
    });

    describe('consumed is what the server did', () => {
        it('kept: no free scans left after an income-only result', async () => {
            mockScanDetailed.mockResolvedValue(scanned([row({ direction: 'income', merchant: 'Student Finance' })]));
            mockRefreshAllowance.mockResolvedValue(allowance(0));
            expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'empty', consumed: true });
            expect(mockRefreshAllowance).toHaveBeenCalledWith('anon-1');
        });

        it('kept even when the app could parse none of the rows the server read', async () => {
            mockScanDetailed.mockResolvedValue(scanned([]));
            mockRefreshAllowance.mockResolvedValue(allowance(0));
            expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'empty', consumed: true });
        });

        it('refunded: a scan left, so the button stays', async () => {
            mockScanDetailed.mockResolvedValue(scanned([row({ dateISO: '2026-09-10' })]));
            mockRefreshAllowance.mockResolvedValue(allowance(1));
            expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'empty', consumed: false });
        });

        it('without a fresh read, falls back to whether the scan read any rows', async () => {
            mockScanDetailed.mockResolvedValue(scanned([row({ dateISO: '2026-09-10' })]));
            mockRefreshAllowance.mockResolvedValue(null);
            expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'empty', consumed: true });

            // A cached allowance from before the scan is not an answer.
            mockRefreshAllowance.mockResolvedValue(allowance(1, false));
            expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'empty', consumed: true });

            mockScanDetailed.mockResolvedValue(scanned([]));
            mockRefreshAllowance.mockRejectedValue(new Error('offline'));
            expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'empty', consumed: false });
        });
    });

    it.each([
        ['PRO_REQUIRED', 'pro_required'],
        ['RATE_LIMIT', 'busy'],
        ['SERVICE_UNAVAILABLE', 'busy'],
        ['Edge Function returned 429', 'busy'],
        ['AUTH_ERROR', 'auth'],
        ['Unexpected token < in JSON', 'unreadable'],
    ])('maps a %s failure to %s', async (message, code) => {
        mockScanDetailed.mockRejectedValue(new Error(message));
        expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'error', code });
    });

    it('is an auth error, without calling the scanner, when there is no session', async () => {
        mockGetSession.mockResolvedValue({ data: { session: null } });
        expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'error', code: 'auth' });
        expect(mockScanDetailed).not.toHaveBeenCalled();
        mockGetSession.mockRejectedValue(new Error('storage'));
        expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'error', code: 'auth' });
    });

    it('deletes only cache-directory copies, after success and after failure', async () => {
        mockScanDetailed.mockResolvedValue(scanned([row()]));
        await scanSpendScreenshots(IMAGES, 'GBP', TODAY);
        expect(mockDeleteAsync.mock.calls).toEqual([
            [`${CACHE}ImagePicker/one.jpg`, { idempotent: true }],
            [`${CACHE}ImagePicker/two.jpg`, { idempotent: true }],
        ]);

        mockDeleteAsync.mockClear();
        mockScanDetailed.mockRejectedValue(new Error('PRO_REQUIRED'));
        await scanSpendScreenshots(IMAGES, 'GBP', TODAY);
        expect(mockDeleteAsync).toHaveBeenCalledTimes(2);
    });

    it('a failed delete never changes the result', async () => {
        mockScanDetailed.mockResolvedValue(scanned([row()]));
        mockDeleteAsync.mockRejectedValue(new Error('EACCES'));
        const res = await scanSpendScreenshots(IMAGES, 'GBP', TODAY);
        expect(res.kind).toBe('rows');
    });
});

describe('mapScanError', () => {
    it('maps the plan flow auth error and unknown values', () => {
        expect(mapScanError(new StatementScanError('auth', 'x'))).toBe('auth');
        expect(mapScanError(new StatementScanError('busy', 'x'))).toBe('unreadable');
        expect(mapScanError('RATE_LIMIT')).toBe('busy');
        expect(mapScanError(undefined)).toBe('unreadable');
        expect(mapScanError({ message: 'PRO_REQUIRED' })).toBe('pro_required');
        expect(mapScanError({ message: 42 })).toBe('unreadable');
    });
});

// ── lib/scanTransactions, for real ────────────────────────────────────────
describe('pickTransactionScreenshotsWithStatus', () => {
    const asset = (name: string, over: Record<string, unknown> = {}) =>
        ({ uri: `${CACHE}ImagePicker/${name}.jpg`, base64: `b64-${name}`, mimeType: 'image/png', ...over });

    it('opens the system picker without asking for Photos access', async () => {
        mockLaunchLibrary.mockResolvedValue({ canceled: true, assets: null });
        await actual.pickTransactionScreenshotsWithStatus();
        expect(mockRequestLibraryPermission).not.toHaveBeenCalled();
        expect(mockLaunchLibrary).toHaveBeenCalledWith(expect.objectContaining({
            base64: true, allowsMultipleSelection: true, selectionLimit: actual.MAX_SCAN_SCREENSHOTS,
        }));
    });

    it('is cancelled on cancel, an empty selection or no assets', async () => {
        for (const result of [{ canceled: true, assets: null }, { canceled: false, assets: [] }, { canceled: false, assets: null }]) {
            mockLaunchLibrary.mockResolvedValueOnce(result);
            expect(await actual.pickTransactionScreenshotsWithStatus()).toEqual({ status: 'cancelled' });
        }
        expect(mockDeleteAsync).not.toHaveBeenCalled();
    });

    it('returns picked images, reading base64 from disk when the picker gave none', async () => {
        mockReadAsString.mockResolvedValue('from-disk');
        mockLaunchLibrary.mockResolvedValue({ canceled: false, assets: [
            asset('one'), asset('two', { base64: null, mimeType: undefined }),
        ] });
        expect(await actual.pickTransactionScreenshotsWithStatus()).toEqual({ status: 'picked', images: [
            { uri: `${CACHE}ImagePicker/one.jpg`, base64: 'b64-one', mimeType: 'image/png' },
            { uri: `${CACHE}ImagePicker/two.jpg`, base64: 'from-disk', mimeType: 'image/jpeg' },
        ] });
        expect(mockReadAsString).toHaveBeenCalledWith(`${CACHE}ImagePicker/two.jpg`, { encoding: 'base64' });
        expect(mockDeleteAsync).not.toHaveBeenCalled();
    });

    it('still throws on an oversized screenshot, after deleting every cache copy', async () => {
        mockLaunchLibrary.mockResolvedValue({ canceled: false, assets: [
            asset('one'), asset('huge', { base64: 'A'.repeat(7_000_001) }), { uri: 'file:///var/photos/original.jpg', base64: 'x' },
        ] });
        await expect(actual.pickTransactionScreenshotsWithStatus()).rejects.toThrow('too large');
        expect(mockDeleteAsync.mock.calls).toEqual([
            [`${CACHE}ImagePicker/one.jpg`, { idempotent: true }],
            [`${CACHE}ImagePicker/huge.jpg`, { idempotent: true }],
        ]);
    });

    it('still throws on an unreadable screenshot, after deleting every cache copy', async () => {
        mockReadAsString.mockResolvedValue('');
        mockLaunchLibrary.mockResolvedValue({ canceled: false, assets: [asset('blank', { base64: null })] });
        await expect(actual.pickTransactionScreenshotsWithStatus()).rejects.toThrow('Could not read');
        expect(mockDeleteAsync).toHaveBeenCalledWith(`${CACHE}ImagePicker/blank.jpg`, { idempotent: true });
    });

    it('keeps the first six and deletes the copies of any past the limit', async () => {
        const names = ['1', '2', '3', '4', '5', '6', '7', '8'];
        mockLaunchLibrary.mockResolvedValue({ canceled: false, assets: names.map(n => asset(n)) });
        const res = await actual.pickTransactionScreenshotsWithStatus();
        expect(res.status === 'picked' && res.images.map(i => i.base64)).toEqual(names.slice(0, 6).map(n => `b64-${n}`));
        expect(mockDeleteAsync.mock.calls.map(c => c[0])).toEqual([`${CACHE}ImagePicker/7.jpg`, `${CACHE}ImagePicker/8.jpg`]);
    });

    it('the legacy picker returns the images, or [] for anything else', async () => {
        mockLaunchLibrary.mockResolvedValueOnce({ canceled: false, assets: [asset('one')] });
        expect(await actual.pickTransactionScreenshots()).toEqual([
            { uri: `${CACHE}ImagePicker/one.jpg`, base64: 'b64-one', mimeType: 'image/png' },
        ]);
        mockLaunchLibrary.mockResolvedValueOnce({ canceled: true, assets: null });
        expect(await actual.pickTransactionScreenshots()).toEqual([]);
        mockLaunchLibrary.mockResolvedValueOnce({ canceled: false, assets: [asset('huge', { base64: 'A'.repeat(7_000_001) })] });
        await expect(actual.pickTransactionScreenshots()).rejects.toThrow('too large');
        expect(mockRequestLibraryPermission).not.toHaveBeenCalled();
    });

    // Last in this block: it swaps the picker module out and puts it back.
    it('is unavailable when the native module is missing', async () => {
        jest.resetModules();
        jest.doMock('expo-image-picker', () => { throw new Error('Cannot find native module ExponentImagePicker'); });
        try {
            const fresh = jest.requireActual('../lib/scanTransactions') as typeof import('../lib/scanTransactions');
            expect(await fresh.pickTransactionScreenshotsWithStatus()).toEqual({ status: 'unavailable' });
            expect(await fresh.pickTransactionScreenshots()).toEqual([]);
            expect(mockLaunchLibrary).not.toHaveBeenCalled();
        } finally {
            jest.resetModules();
            jest.doMock('expo-image-picker', () => ({
                MediaTypeOptions: { Images: 'Images' },
                launchImageLibraryAsync: (...a: unknown[]) => mockLaunchLibrary(...a),
                requestMediaLibraryPermissionsAsync: (...a: unknown[]) => mockRequestLibraryPermission(...a),
            }));
        }
    });
});

describe('scanTransactionScreenshotsDetailed', () => {
    const reply = JSON.stringify({ transactions: [
        { merchant: 'Pret', amount: 3.2, date: '2026-09-23', direction: 'expense', category: 'Food' },
        { merchant: 'Tesco', amount: 12, date: null, direction: 'expense', category: 'Food' },
        { merchant: 'Uber', amount: 8, date: '2026-09-24', direction: 'expense', category: 'Transport' },
        { merchant: 'Greggs', amount: 2, date: '2026-09-22', direction: 'expense', category: 'Food' },
        { merchant: 'Old', amount: 5, date: '2024-01-01', direction: 'expense', category: 'Other' },
        { merchant: 'Bad', amount: 'x', date: '2026-09-23' },
    ] });

    it('flags exactly the rows whose date the parser made up', async () => {
        mockInvokeGemini.mockResolvedValue(reply);
        const res = await actual.scanTransactionScreenshotsDetailed('user-1', IMAGES, 'GBP', TODAY);
        expect(res.rows.map(r => [r.merchant, r.dateISO])).toEqual([
            ['Pret', TODAY], ['Tesco', TODAY], ['Uber', TODAY], ['Greggs', '2026-09-22'], ['Old', TODAY],
        ]);
        const undated = res.rows.filter(r => res.undatedIds.has(r.id)).map(r => r.merchant);
        // No date, a future date and one over a year old were all filled in with today.
        expect(undated).toEqual(['Tesco', 'Uber', 'Old']);
    });

    it("sends and parses against the caller's today, so a scan after midnight agrees with the review window", async () => {
        mockInvokeGemini.mockResolvedValue(reply);
        // The flow's `today` is 24 Sep: "Uber" on the 24th is a real date now.
        const res = await actual.scanTransactionScreenshotsDetailed('user-1', IMAGES, 'GBP', '2026-09-24');
        expect(mockInvokeGemini).toHaveBeenCalledWith('scan_transactions', expect.objectContaining({ todayISO: '2026-09-24' }));
        const uber = res.rows.find(r => r.merchant === 'Uber')!;
        expect(uber.dateISO).toBe('2026-09-24');
        expect(res.undatedIds.has(uber.id)).toBe(false);
    });

    it('defaults to the device date, and scanTransactionScreenshots passes today through', async () => {
        mockInvokeGemini.mockResolvedValue(reply);
        const now = new Date();
        const local = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        await actual.scanTransactionScreenshotsDetailed('user-1', IMAGES, 'GBP');
        await actual.scanTransactionScreenshotsDetailed('user-1', IMAGES, 'GBP', 'not-a-date');
        expect(mockInvokeGemini.mock.calls.map(c => (c[1] as { todayISO: string }).todayISO)).toEqual([local, local]);

        mockInvokeGemini.mockClear();
        const rows = await actual.scanTransactionScreenshots('user-1', IMAGES, 'GBP', TODAY);
        expect(mockInvokeGemini).toHaveBeenCalledWith('scan_transactions', expect.objectContaining({ todayISO: TODAY }));
        expect(rows).toHaveLength(5);
    });

    it('an empty reply has no rows and nothing undated', async () => {
        mockInvokeGemini.mockResolvedValue('{"transactions":[]}');
        const res = await actual.scanTransactionScreenshotsDetailed('user-1', IMAGES, 'GBP', TODAY);
        expect(res.rows).toEqual([]);
        expect(res.undatedIds.size).toBe(0);
    });
});
