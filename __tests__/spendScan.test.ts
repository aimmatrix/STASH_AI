/**
 * __tests__/spendScan.test.ts
 *
 * The onboarding spend scan never opens a paywall and never keeps images:
 * every failure maps to one of four codes the screen turns into "Type it
 * instead" copy, only yesterday's and today's expenses come back for review,
 * and picker copies in the cache directory are deleted whatever happened.
 */

const mockEnsureScanSession = jest.fn();
const mockPickWithStatus = jest.fn();
const mockScan = jest.fn();
const mockGetSession = jest.fn();
const mockDeleteAsync = jest.fn();

jest.mock('../lib/plan/statementScan', () => ({
    ensureScanSession: (...a: unknown[]) => mockEnsureScanSession(...a),
}));
jest.mock('../lib/scanTransactions', () => ({
    pickTransactionScreenshotsWithStatus: (...a: unknown[]) => mockPickWithStatus(...a),
    scanTransactionScreenshots: (...a: unknown[]) => mockScan(...a),
}));
jest.mock('../lib/supabase', () => ({
    supabase: { auth: { getSession: (...a: unknown[]) => mockGetSession(...a) } },
}));
jest.mock('expo-file-system/legacy', () => ({
    cacheDirectory: 'file:///app/Library/Caches/',
    deleteAsync: (...a: unknown[]) => mockDeleteAsync(...a),
}));

import {
    mapScanError,
    pickSpendScreenshots,
    prepareSpendScan,
    scanSpendScreenshots,
} from '../lib/plan/spendScan';
import { StatementScanError } from '../components/onboarding/plan/types';
import type { ScannedTransaction } from '../lib/scanParsing';
import type { PickedScreenshot } from '../lib/scanTransactions';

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

beforeEach(() => {
    jest.clearAllMocks();
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'anon-1' } } } });
    mockDeleteAsync.mockResolvedValue(undefined);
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
