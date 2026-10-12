/**
 * The balance check-in (docs/audits/logging-deep-dive-2026-09-27, option A):
 * lib/balanceCheckIn.ts (pure helpers + the last-check-in read) and
 * lib/balanceCheckInSave.ts (the RPC save and the "what was it on?" relabel).
 * The sheet is covered in balanceCheckInModal.test.tsx.
 */

// ── Supabase: rpc + a chainable, thenable query builder that records calls ──
const mockRpc = jest.fn();
const mockCalls: unknown[][] = [];
let mockResult: { data: unknown; error: unknown } = { data: null, error: null };
function mockBuilder() {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'limit', 'update', 'lt']) {
        b[m] = (...args: unknown[]) => { mockCalls.push([m, ...args]); return b; };
    }
    b.maybeSingle = async () => mockResult;
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(mockResult).then(res, rej);
    return b;
}
jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...args: unknown[]) => mockRpc(...args),
        from: (table: string) => { mockCalls.push(['from', table]); return mockBuilder(); },
    },
}));

const mockInvalidate = jest.fn();
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: (r: string) => mockInvalidate(r) }));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        balanceCheckInOpened: jest.fn(),
        balanceCheckInSaved: jest.fn(),
        balanceCheckInLabelled: jest.fn(),
    },
    markActivatedOnce: jest.fn(async () => {}),
}));
const mockBumpStreak = jest.fn(async (_id: string) => {});
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: (id: string) => mockBumpStreak(id) }));
const mockCancelCheckIn = jest.fn(async () => {});
let mockPending = [0, 0];
const mockFlush = jest.fn(async (_client: unknown, _onComplete?: unknown, _opts?: unknown) => ({ synced: 0, failed: 0, parked: 0, started: true }));
jest.mock('../lib/offlineQueue', () => ({
    getPendingCount: jest.fn(async () => mockPending.shift() ?? 0),
    flushQueueSafe: (client: unknown, onComplete?: unknown, opts?: unknown) => mockFlush(client, onComplete, opts),
}));
jest.mock('../lib/notificationService', () => ({ cancelDailyCheckInReminder: () => mockCancelCheckIn() }));
const mockCancelToday = jest.fn(async (_id: string) => {});
jest.mock('../lib/loggingReminder', () => ({ cancelTodaysLoggingReminder: (id: string) => mockCancelToday(id) }));

import {
    CHECK_IN_CATEGORIES,
    CHECK_IN_MERCHANT,
    checkInDirection,
    checkInFitsMainAccount,
    fetchLastCheckInAt,
    isToday,
    isValidCheckInBalance,
    parseCheckInBalance,
    rememberCheckIn,
} from '../lib/balanceCheckIn';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { labelCheckInSpend, PendingSpendsError, saveBalanceCheckIn } from '../lib/balanceCheckInSave';
import { Analytics } from '../lib/analytics';
import { CATEGORY_NAMES } from '../constants/Categories';

beforeEach(async () => {
    await AsyncStorage.clear();
    mockPending = [0, 0];
    mockFlush.mockClear();
    mockRpc.mockReset();
    mockCalls.length = 0;
    mockResult = { data: null, error: null };
    mockInvalidate.mockClear();
    mockBumpStreak.mockClear();
    mockCancelCheckIn.mockClear();
    mockCancelToday.mockClear();
    (Analytics.balanceCheckInSaved as jest.Mock).mockClear();
    (Analytics.balanceCheckInLabelled as jest.Mock).mockClear();
});

describe('pure helpers', () => {
    it('reads the direction from the signed difference, ignoring sub-penny noise', () => {
        expect(checkInDirection(-17.6)).toBe('down');
        expect(checkInDirection(50)).toBe('up');
        expect(checkInDirection(0)).toBe('same');
        expect(checkInDirection(0.004)).toBe('same');
        expect(checkInDirection(Number.NaN)).toBe('same');
    });

    it('accepts only a number of 0 or more (what the RPC accepts)', () => {
        expect(isValidCheckInBalance(0)).toBe(true);
        expect(isValidCheckInBalance(212.4)).toBe(true);
        expect(isValidCheckInBalance(-1)).toBe(false);
        expect(isValidCheckInBalance(Number.NaN)).toBe(false);
    });

    it('parses a typed balance strictly: two decimals at most, never negative', () => {
        expect(parseCheckInBalance('212.40')).toBe(212.4);
        expect(parseCheckInBalance('212,40')).toBe(212.4);
        expect(parseCheckInBalance('£1,212.40')).toBe(1212.4);
        expect(parseCheckInBalance('0')).toBe(0);
        expect(parseCheckInBalance('212.')).toBe(212);
        // Keystrokes landing twice, or a paste: parseMoneyInput alone reads 2424.382424.
        expect(parseCheckInBalance('2424.382424.38')).toBeNaN();
        expect(parseCheckInBalance('12.345')).toBeNaN();
        expect(parseCheckInBalance('-5')).toBeNaN();
        expect(parseCheckInBalance('')).toBeNaN();
        expect(parseCheckInBalance('abc')).toBeNaN();
        expect(parseCheckInBalance('0.1')).toBe(0.1);
        expect(parseCheckInBalance('19.99')).toBe(19.99);
    });

    it('compares on the device calendar day', () => {
        const now = new Date(2026, 8, 27, 21, 0);
        expect(isToday(new Date(2026, 8, 27, 0, 5).toISOString(), now)).toBe(true);
        expect(isToday(new Date(2026, 8, 26, 23, 55).toISOString(), now)).toBe(false);
        expect(isToday(null, now)).toBe(false);
        expect(isToday('not a date', now)).toBe(false);
    });

    it('checks in on the main account unless the money lives in bank accounts (Home hides an empty main account)', () => {
        expect(checkInFitsMainAccount(230, 0)).toBe(true);
        expect(checkInFitsMainAccount(0, 0)).toBe(true);
        expect(checkInFitsMainAccount(230, 2)).toBe(true);
        expect(checkInFitsMainAccount(0, 1)).toBe(false);
        expect(checkInFitsMainAccount(null, 1)).toBe(false);
    });

    it('offers only real spending categories as chips', () => {
        for (const c of CHECK_IN_CATEGORIES) expect(CATEGORY_NAMES).toContain(c);
        expect(CHECK_IN_CATEGORIES).not.toContain('Savings');
    });
});

describe('saveBalanceCheckIn', () => {
    it('saves through the atomic RPC with the check-in marker and reports a drop', async () => {
        mockRpc.mockResolvedValue({ data: { new_balance: 212.4, difference: -17.6, transaction_id: 'tx1' }, error: null });
        const result = await saveBalanceCheckIn('u1', 212.4, 'reminder');
        expect(mockRpc).toHaveBeenCalledWith('set_manual_wallet_balance_with_adjustment', {
            p_user_id: 'u1',
            p_new_balance: 212.4,
            p_description: CHECK_IN_MERCHANT,
        });
        expect(result).toEqual({ direction: 'down', amount: 17.6, transactionId: 'tx1' });
        expect(mockInvalidate).toHaveBeenCalledWith('balance-checkin');
        expect(mockBumpStreak).toHaveBeenCalledWith('u1');
        expect(mockCancelCheckIn).toHaveBeenCalled();
        // No currency given: no money band either (a band is never sent without its currency).
        expect(Analytics.balanceCheckInSaved).toHaveBeenCalledWith({ direction: 'down', source: 'reminder' }, { queue_flushed_first: false });
    });

    it('adds the correction band with its currency, and whether the queue was flushed first', async () => {
        mockPending = [2, 0];
        mockRpc.mockResolvedValue({ data: { difference: -17.6, transaction_id: 'tx1' }, error: null });
        await saveBalanceCheckIn('u1', 212.4, 'reminder', 'GBP');
        expect(Analytics.balanceCheckInSaved).toHaveBeenCalledWith(
            { direction: 'down', source: 'reminder' },
            { queue_flushed_first: true, difference_band: '10-50', currency_iso: 'GBP' },
        );
        expect(mockFlush).toHaveBeenCalledWith(expect.anything(), undefined, { trigger: 'balance_checkin' });
    });

    it('a throwing analytics builder never fails the saved check-in', async () => {
        (Analytics.balanceCheckInSaved as jest.Mock).mockImplementationOnce(() => { throw new Error('analytics down'); });
        mockRpc.mockResolvedValue({ data: { difference: -4, transaction_id: 'tx1' }, error: null });
        await expect(saveBalanceCheckIn('u1', 96, 'reminder', '£')).resolves.toEqual({ direction: 'down', amount: 4, transactionId: 'tx1' });
    });

    // One reminder per person per day: today's daily reminder stands down once
    // the day has a check-in, including an unchanged balance (no row written).
    it.each([
        ['a drop', { data: { difference: -17.6, transaction_id: 'tx1' }, error: null }],
        ['an unchanged balance', { data: { difference: 0 }, error: null }],
    ])('cancels today\u2019s daily reminder after %s', async (_label, rpc) => {
        mockRpc.mockResolvedValue(rpc);
        await saveBalanceCheckIn('u1', 212.4, 'plan_card');
        expect(mockCancelToday).toHaveBeenCalledTimes(1);
        expect(mockCancelToday).toHaveBeenCalledWith('u1');
    });

    it('leaves the daily reminder alone when the save fails', async () => {
        mockRpc.mockResolvedValue({ data: null, error: new Error('network') });
        await expect(saveBalanceCheckIn('u1', 212.4, 'plan_card')).rejects.toThrow('network');
        expect(mockCancelToday).not.toHaveBeenCalled();
    });

    it('has no row to label when nothing changed, but still counts as checked in today', async () => {
        mockRpc.mockResolvedValue({ data: { new_balance: 230, difference: 0 }, error: null });
        await expect(saveBalanceCheckIn('u1', 230, 'plan_card')).resolves.toEqual({ direction: 'same', amount: 0, transactionId: null });
        mockResult = { data: null, error: null };
        expect(isToday(await fetchLastCheckInAt('u1'))).toBe(true);
    });

    it('reads a numeric-string difference (PostgREST numeric)', async () => {
        mockRpc.mockResolvedValue({ data: { difference: '50.00', transaction_id: 'tx2' }, error: null });
        await expect(saveBalanceCheckIn('u1', 280, 'link')).resolves.toEqual({ direction: 'up', amount: 50, transactionId: 'tx2' });
    });

    it('answers a sub-penny change as "same" without writing a £0.00 row', async () => {
        // A legacy balance with more than two decimals (profiles.manual_wallet_balance is unconstrained).
        mockResult = { data: { manual_wallet_balance: '2424.382424', wallet_balance: null }, error: null };
        await expect(saveBalanceCheckIn('u1', 2424.38, 'reminder')).resolves.toEqual({ direction: 'same', amount: 0, transactionId: null });
        expect(mockRpc).not.toHaveBeenCalled();
        expect(mockBumpStreak).toHaveBeenCalledWith('u1');
        expect(Analytics.balanceCheckInSaved).toHaveBeenCalledWith({ direction: 'same', source: 'reminder' }, { queue_flushed_first: false });
    });

    it('still saves a real change when the tracked balance is known', async () => {
        mockResult = { data: { manual_wallet_balance: 230, wallet_balance: 230 }, error: null };
        mockRpc.mockResolvedValue({ data: { difference: -17.6, transaction_id: 'tx1' }, error: null });
        await expect(saveBalanceCheckIn('u1', 212.4, 'reminder')).resolves.toEqual({ direction: 'down', amount: 17.6, transactionId: 'tx1' });
        expect(mockRpc).toHaveBeenCalledTimes(1);
    });

    it('flushes offline spends first, so a queued spend is not deducted twice', async () => {
        mockPending = [2, 0];
        mockRpc.mockResolvedValue({ data: { difference: -4, transaction_id: 'tx1' }, error: null });
        await expect(saveBalanceCheckIn('u1', 96, 'reminder')).resolves.toEqual({ direction: 'down', amount: 4, transactionId: 'tx1' });
        expect(mockFlush).toHaveBeenCalledTimes(1);
    });

    it('refuses to save while offline spends are still queued', async () => {
        mockPending = [1, 1];
        await expect(saveBalanceCheckIn('u1', 96, 'reminder')).rejects.toBeInstanceOf(PendingSpendsError);
        expect(mockRpc).not.toHaveBeenCalled();
        expect(mockBumpStreak).not.toHaveBeenCalled();
    });

    it('throws on an RPC error and runs no side effects', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { message: 'network' } });
        await expect(saveBalanceCheckIn('u1', 10, 'reminder')).rejects.toBeTruthy();
        expect(mockInvalidate).not.toHaveBeenCalled();
        expect(mockBumpStreak).not.toHaveBeenCalled();
    });

    it('never calls the RPC with a balance it would refuse', async () => {
        await expect(saveBalanceCheckIn('u1', -5, 'reminder')).rejects.toBeTruthy();
        await expect(saveBalanceCheckIn('u1', Number.NaN, 'reminder')).rejects.toBeTruthy();
        expect(mockRpc).not.toHaveBeenCalled();
    });
});

describe('labelCheckInSpend', () => {
    it('turns only this unlabelled check-in drop into real spending', async () => {
        mockResult = { data: [{ id: 'tx1' }], error: null };
        await labelCheckInSpend('u1', 'tx1', 'Food');
        expect(mockCalls).toEqual([
            ['from', 'transactions'],
            ['update', { type: 'expense', category: 'Food' }],
            ['eq', 'id', 'tx1'],
            ['eq', 'user_id', 'u1'],
            ['eq', 'merchant', CHECK_IN_MERCHANT],
            ['eq', 'category', 'Adjustment'],
            ['lt', 'amount', 0],
            ['select', 'id'],
        ]);
        expect(Analytics.balanceCheckInLabelled).toHaveBeenCalledWith({ category: 'Food' });
    });

    it('throws when nothing matched (PostgREST says no error), so the user is not told it saved', async () => {
        mockResult = { data: [], error: null };
        await expect(labelCheckInSpend('u1', 'tx1', 'Food')).rejects.toBeTruthy();
        expect(Analytics.balanceCheckInLabelled).not.toHaveBeenCalled();
    });

    it('throws when the update fails', async () => {
        mockResult = { data: null, error: { message: 'denied' } };
        await expect(labelCheckInSpend('u1', 'tx1', 'Food')).rejects.toBeTruthy();
        expect(Analytics.balanceCheckInLabelled).not.toHaveBeenCalled();
    });
});

describe('fetchLastCheckInAt', () => {
    it('reads the newest check-in row', async () => {
        mockResult = { data: { created_at: '2026-09-27T19:00:00Z' }, error: null };
        await expect(fetchLastCheckInAt('u1')).resolves.toBe('2026-09-27T19:00:00Z');
        expect(mockCalls).toContainEqual(['eq', 'merchant', CHECK_IN_MERCHANT]);
        expect(mockCalls).toContainEqual(['order', 'created_at', { ascending: false }]);
    });

    it('returns null on an error instead of throwing (the plan card must still load)', async () => {
        mockResult = { data: null, error: { message: 'x' } };
        await expect(fetchLastCheckInAt('u1')).resolves.toBeNull();
    });

    it('uses the later of the server row and this device\'s record', async () => {
        await rememberCheckIn('u1', new Date('2026-09-27T20:00:00Z'));
        mockResult = { data: { created_at: '2026-09-26T19:00:00Z' }, error: null };
        await expect(fetchLastCheckInAt('u1')).resolves.toBe('2026-09-27T20:00:00.000Z');
        mockResult = { data: { created_at: '2026-09-28T08:00:00Z' }, error: null };
        await expect(fetchLastCheckInAt('u1')).resolves.toBe('2026-09-28T08:00:00Z');
    });

    it('falls back to this device\'s record when the server read fails, per account', async () => {
        await rememberCheckIn('u1', new Date('2026-09-27T20:00:00Z'));
        mockResult = { data: null, error: { message: 'offline' } };
        await expect(fetchLastCheckInAt('u1')).resolves.toBe('2026-09-27T20:00:00.000Z');
        await expect(fetchLastCheckInAt('u2')).resolves.toBeNull();
    });
});
