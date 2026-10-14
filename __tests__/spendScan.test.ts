/**
 * __tests__/spendScan.test.ts
 *
 * The onboarding spend scan never opens a paywall and never keeps images:
 * every failure maps to one of four codes the screen turns into "Type it
 * instead" copy, only yesterday's and today's expenses come back for review,
 * and picker copies in the cache directory are deleted whatever happened.
 *
 * Also covers the picker split in lib/scanTransactions (BUILD_SPEC §5.7), run
 * for real: no Photos permission request, and the legacy picker delegates.
 */

const mockEnsureScanSession = jest.fn();
const mockPickWithStatus = jest.fn();
const mockScan = jest.fn();
const mockGetSession = jest.fn();
const mockDeleteAsync = jest.fn();
const mockReadAsString = jest.fn();
const mockLaunchLibrary = jest.fn();
const mockBeginHandoff = jest.fn();
const mockRequestLibraryPermission = jest.fn();

jest.mock('../lib/scanAllowance', () => ({ beginScanHandoff: (...a: unknown[]) => mockBeginHandoff(...a) }));
jest.mock('../lib/plan/statementScan', () => ({
    ensureScanSession: (...a: unknown[]) => mockEnsureScanSession(...a),
}));
// The real module with the picker and the scan replaced: the cache cleanup
// stays real so the deletes asserted below are the ones the app makes, and the
// picker itself is also run for real at the end.
jest.mock('../lib/scanTransactions', () => ({
    ...jest.requireActual('../lib/scanTransactions'),
    pickTransactionScreenshotsWithStatus: (...a: unknown[]) => mockPickWithStatus(...a),
    scanTransactionScreenshots: (...a: unknown[]) => mockScan(...a),
}));
jest.mock('../lib/supabase', () => ({
    supabase: { auth: { getSession: (...a: unknown[]) => mockGetSession(...a) } },
}));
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
// lib/scanTransactions' own imports, as in applyScannedTransactions.test.ts.
jest.mock('../lib/gemini_v2', () => ({ invokeGeminiProxy: jest.fn() }));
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

import { readFileSync } from 'fs';
import { join } from 'path';
import {
    mapScanError,
    pickSpendScreenshots,
    prepareSpendScan,
    scanSpendScreenshots,
} from '../lib/plan/spendScan';
import { defaultIncluded } from '../lib/plan/planSpend';
import { StatementScanError } from '../components/onboarding/plan/types';
import { parseScanResult, type ScannedTransaction } from '../lib/scanParsing';
import type { PickedScreenshot } from '../lib/scanTransactions';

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
    similarTo: null,
    isSubscription: false,
    suggestedCycle: null,
    ...over,
});

/** What the model returns for a screenshot, parsed exactly as scanTransactionScreenshots parses it. */
const parsedReply = (transactions: Record<string, unknown>[]) =>
    parseScanResult(JSON.stringify({ transactions }), TODAY);

beforeEach(() => {
    jest.clearAllMocks();
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'anon-1' } } } });
    mockDeleteAsync.mockResolvedValue(undefined);
});

describe('prepareSpendScan', () => {
    beforeEach(() => {
        mockBeginHandoff.mockReset();
        mockBeginHandoff.mockResolvedValue('tok-1');
    });

    it('asks for a guest hand-off token once the session exists, without waiting for it', async () => {
        mockEnsureScanSession.mockResolvedValue(undefined);
        mockBeginHandoff.mockReturnValue(new Promise(() => {}));
        expect(await prepareSpendScan()).toBe(true);
        expect(mockBeginHandoff).toHaveBeenCalledTimes(1);
    });

    it('a failing hand-off never fails the scan', async () => {
        mockEnsureScanSession.mockResolvedValue(undefined);
        mockBeginHandoff.mockRejectedValue(new Error('offline'));
        expect(await prepareSpendScan()).toBe(true);
    });

    it('no session, no hand-off request', async () => {
        mockEnsureScanSession.mockRejectedValue(new StatementScanError('auth', 'no session'));
        expect(await prepareSpendScan()).toBe(false);
        expect(mockBeginHandoff).not.toHaveBeenCalled();
    });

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
});

describe('scanSpendScreenshots', () => {
    it("returns yesterday's and today's expenses for review, using the session's id", async () => {
        mockScan.mockResolvedValue([
            row({ id: 'a' }),
            row({ id: 'b', dateISO: '2026-09-22', duplicate: true, duplicateReason: 'history' }),
            row({ id: 'c', dateISO: '2026-09-20' }),
            row({ id: 'd', direction: 'income' }),
        ]);
        const res = await scanSpendScreenshots(IMAGES, 'GBP', TODAY);
        expect(mockScan).toHaveBeenCalledWith('anon-1', IMAGES, 'GBP');
        expect(res.kind).toBe('rows');
        expect(res.kind === 'rows' && res.rows.map(r => r.id)).toEqual(['a', 'b']);
    });

    it('a scrolled screenshot with no date header still reaches review (the server kept the scan for it)', async () => {
        mockScan.mockResolvedValue(parsedReply([
            { merchant: 'Pret', amount: 3.2, date: null, direction: 'expense', category: 'Food' },
            { merchant: 'Tesco', amount: 12, date: null, direction: 'expense', category: 'Food' },
        ]));
        const res = await scanSpendScreenshots(IMAGES, 'GBP', TODAY);
        expect(res.kind === 'rows' && res.rows.map(r => [r.merchant, r.dateISO, defaultIncluded(r)])).toEqual([
            ['Pret', TODAY, true], ['Tesco', TODAY, true],
        ]);
    });

    it('an undated copy picked first keeps its dated twin as the repeat, both visible', async () => {
        // Two overlapping screenshots: the scrolled one (no header) first, then
        // the one showing "Today". The same Pret spend comes back twice.
        mockScan.mockResolvedValue(parsedReply([
            { merchant: 'Pret', amount: 3.2, date: null, direction: 'expense', category: 'Food' },
            { merchant: 'Pret', amount: 3.2, date: TODAY, direction: 'expense', category: 'Food' },
        ]));
        const res = await scanSpendScreenshots(IMAGES, 'GBP', TODAY);
        expect(res.kind).toBe('rows');
        const rows = res.kind === 'rows' ? res.rows : [];
        // The review shows both: the first ticked, the second an unticked repeat
        // of a row the student can see — so the spend is counted exactly once.
        expect(rows.map(r => [r.duplicate, r.duplicateReason, defaultIncluded(r)])).toEqual([
            [false, null, true], [true, 'batch', false],
        ]);
    });

    it('filters income out and reports a consumed scan when only income came back', async () => {
        mockScan.mockResolvedValue([row({ direction: 'income', merchant: 'Student Finance' })]);
        expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'empty', consumed: true });
    });

    it('reports an unconsumed scan when the server found nothing (it refunds)', async () => {
        mockScan.mockResolvedValue([]);
        expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'empty', consumed: false });
    });

    it('treats older-only rows as empty but consumed', async () => {
        mockScan.mockResolvedValue([row({ dateISO: '2026-09-10' })]);
        expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'empty', consumed: true });
    });

    it.each([
        ['PRO_REQUIRED', 'pro_required'],
        ['RATE_LIMIT', 'busy'],
        ['SERVICE_UNAVAILABLE', 'busy'],
        ['Edge Function returned 429', 'busy'],
        ['AUTH_ERROR', 'auth'],
        ['Unexpected token < in JSON', 'unreadable'],
    ])('maps a %s failure to %s', async (message, code) => {
        mockScan.mockRejectedValue(new Error(message));
        expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'error', code });
    });

    it('is an auth error, without calling the scanner, when there is no session', async () => {
        mockGetSession.mockResolvedValue({ data: { session: null } });
        expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'error', code: 'auth' });
        expect(mockScan).not.toHaveBeenCalled();
        mockGetSession.mockRejectedValue(new Error('storage'));
        expect(await scanSpendScreenshots(IMAGES, 'GBP', TODAY)).toEqual({ kind: 'error', code: 'auth' });
    });

    it('deletes only cache-directory copies, after success and after failure', async () => {
        mockScan.mockResolvedValue([row()]);
        await scanSpendScreenshots(IMAGES, 'GBP', TODAY);
        expect(mockDeleteAsync.mock.calls).toEqual([
            [`${CACHE}ImagePicker/one.jpg`, { idempotent: true }],
            [`${CACHE}ImagePicker/two.jpg`, { idempotent: true }],
        ]);

        mockDeleteAsync.mockClear();
        mockScan.mockRejectedValue(new Error('PRO_REQUIRED'));
        await scanSpendScreenshots(IMAGES, 'GBP', TODAY);
        expect(mockDeleteAsync).toHaveBeenCalledTimes(2);
    });

    it('a failed delete never changes the result', async () => {
        mockScan.mockResolvedValue([row()]);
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

// ── lib/scanTransactions picker split, for real ───────────────────────────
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
    });

    it('still throws on an oversized or unreadable screenshot', async () => {
        mockLaunchLibrary.mockResolvedValueOnce({ canceled: false, assets: [asset('huge', { base64: 'A'.repeat(7_000_001) })] });
        await expect(actual.pickTransactionScreenshotsWithStatus()).rejects.toThrow('too large');
        mockReadAsString.mockResolvedValue('');
        mockLaunchLibrary.mockResolvedValueOnce({ canceled: false, assets: [asset('blank', { base64: null })] });
        await expect(actual.pickTransactionScreenshotsWithStatus()).rejects.toThrow('Could not read');
    });

    it('deletes every cache copy before throwing on an oversized screenshot', async () => {
        mockLaunchLibrary.mockResolvedValueOnce({ canceled: false, assets: [
            asset('ok'), asset('huge', { base64: 'A'.repeat(7_000_001) }), asset('never-read'),
        ] });
        await expect(actual.pickTransactionScreenshotsWithStatus()).rejects.toThrow('too large');
        const deleted = mockDeleteAsync.mock.calls.map((c) => c[0]).sort();
        expect(deleted).toEqual(['ok', 'huge', 'never-read'].map((n) => `${CACHE}ImagePicker/${n}.jpg`).sort());
    });

    it('deletes every cache copy when reading one from disk throws', async () => {
        mockReadAsString.mockRejectedValueOnce(new Error('EIO'));
        mockLaunchLibrary.mockResolvedValueOnce({ canceled: false, assets: [asset('ok'), asset('broken', { base64: null })] });
        await expect(actual.pickTransactionScreenshotsWithStatus()).rejects.toThrow('EIO');
        expect(mockDeleteAsync.mock.calls.map((c) => c[0]).sort())
            .toEqual([`${CACHE}ImagePicker/broken.jpg`, `${CACHE}ImagePicker/ok.jpg`]);
    });

    it('keeps the first six and deletes the copies of the rest', async () => {
        const names = ['1', '2', '3', '4', '5', '6', '7', '8'];
        mockLaunchLibrary.mockResolvedValue({ canceled: false, assets: names.map(n => asset(n)) });
        const res = await actual.pickTransactionScreenshotsWithStatus();
        expect(res.status === 'picked' && res.images.map(i => i.base64)).toEqual(names.slice(0, 6).map(n => `b64-${n}`));
        expect(mockDeleteAsync.mock.calls.map((c) => c[0])).toEqual([`${CACHE}ImagePicker/7.jpg`, `${CACHE}ImagePicker/8.jpg`]);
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


describe('guest preview honesty', () => {
    it('a pending answer (409) reads as busy, never as the scan being used up', () => {
        expect(mapScanError(new Error('free_scan_pending'))).toBe('busy');
        expect(mapScanError(new Error('scan_in_progress'))).toBe('busy');
        expect(mapScanError(new Error('PRO_REQUIRED'))).toBe('pro_required');
    });

    it('the used-up copy names the preview and the account\'s 3 scans, and promises nothing unlocked', () => {
        const flow = readFileSync(join(__dirname, '../components/onboarding/plan/PlanOnboardingFlow.tsx'), 'utf8');
        const block = flow.slice(flow.indexOf('const SPEND_SCAN_MESSAGES'), flow.indexOf('} as const;'));
        expect(block).toContain("You've used your preview scan. Type it in for now — your account includes 3 free scans in total.");
        expect(block).not.toMatch(/unlock/i);
        expect(block).not.toContain('Your free scan has been used');
        // Never a paywall in onboarding.
        expect(block).not.toMatch(/paywall/i);
    });

    it('a signed-in account that is out of scans gets plain "free scans" copy, not the guest preview line', () => {
        const flow = readFileSync(join(__dirname, '../components/onboarding/plan/PlanOnboardingFlow.tsx'), 'utf8');
        expect(flow).toContain("pro_required_account: \"You've used your free scans. Type it in instead.\"");
        expect(flow).toContain("res.code === 'pro_required' && durableAccount");
    });
});
