/**
 * lib/firstDaysGate.ts — the 72h "first days" window and the per-install
 * active-day counter that gates review/survey asks.
 */
const mockStorage: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (key: string) => mockStorage[key] ?? null),
        setItem: jest.fn(async (key: string, value: string) => { mockStorage[key] = value; }),
    },
}));

jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useInFirstDays } from '../hooks/useInFirstDays';
import {
    ESTABLISHED_ACCOUNT_DAYS,
    FIRST_DAYS_MS,
    MIN_ACTIVE_DAYS_FOR_ASKS,
    getActiveDayCount,
    hasEnoughActiveDays,
    isInFirstDays,
    activeDaysKey,
    localDayKey,
    recordActiveDay,
} from '../lib/firstDaysGate';

beforeEach(() => {
    jest.clearAllMocks();
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
});

describe('isInFirstDays', () => {
    const created = '2026-09-20T12:00:00.000Z';
    const t0 = Date.parse(created);

    it('is true inside 72h and false from 72h on', () => {
        expect(FIRST_DAYS_MS).toBe(72 * 60 * 60 * 1000);
        expect(isInFirstDays(created, t0)).toBe(true);
        expect(isInFirstDays(created, t0 + FIRST_DAYS_MS - 1)).toBe(true);
        expect(isInFirstDays(created, t0 + FIRST_DAYS_MS)).toBe(false);
        expect(isInFirstDays(created, t0 + 10 * FIRST_DAYS_MS)).toBe(false);
    });

    it.each([[undefined], [null], [''], ['garbage'], ['   ']])('is false for %p', (value) => {
        expect(isInFirstDays(value as string | null | undefined, t0)).toBe(false);
    });
});

describe('localDayKey', () => {
    it('uses the local calendar date, zero-padded', () => {
        expect(localDayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
        expect(localDayKey(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31');
    });
});

describe('active days', () => {
    const A = { userId: 'user-a', createdAt: '2026-09-20T12:00:00.000Z' };
    const NEW_ACCOUNT_NOW = Date.parse('2026-09-24T12:00:00.000Z');

    it('counts two opens on the same day as one', async () => {
        await recordActiveDay(A, new Date(2026, 8, 23, 9));
        await recordActiveDay(A, new Date(2026, 8, 23, 21));
        await expect(getActiveDayCount()).resolves.toBe(1);
        await recordActiveDay(A, new Date(2026, 8, 24, 9));
        await expect(getActiveDayCount()).resolves.toBe(2);
        await expect(getActiveDayCount('user-a')).resolves.toBe(2);
    });

    it('keeps only the newest 30 distinct days, per user', async () => {
        for (let i = 0; i < 35; i++) await recordActiveDay(A, new Date(2026, 7, 1 + i, 12));
        const days: string[] = JSON.parse(mockStorage[activeDaysKey('user-a')]);
        expect(days).toHaveLength(30);
        expect(days[0]).toBe(localDayKey(new Date(2026, 7, 35, 12)));
        expect(days).not.toContain('2026-08-01');
        await expect(getActiveDayCount()).resolves.toBe(30);
    });

    it('needs MIN_ACTIVE_DAYS_FOR_ASKS distinct days for a new account', async () => {
        expect(MIN_ACTIVE_DAYS_FOR_ASKS).toBe(5);
        for (let i = 0; i < 4; i++) await recordActiveDay(A, new Date(2026, 8, 1 + i, 12));
        await expect(hasEnoughActiveDays(undefined, { now: NEW_ACCOUNT_NOW })).resolves.toBe(false);
        await recordActiveDay(A, new Date(2026, 8, 10, 12));
        await expect(hasEnoughActiveDays(undefined, { now: NEW_ACCOUNT_NOW })).resolves.toBe(true);
        await expect(hasEnoughActiveDays(6, { now: NEW_ACCOUNT_NOW })).resolves.toBe(false);
    });

    it('a new account on a device an older account used starts from zero', async () => {
        const B = { userId: 'user-b', createdAt: '2026-09-23T08:00:00.000Z' };
        for (let i = 0; i < 6; i++) await recordActiveDay(A, new Date(2026, 8, 1 + i, 12));
        await recordActiveDay(B, new Date(2026, 8, 23, 12));
        await expect(getActiveDayCount()).resolves.toBe(1);
        await expect(hasEnoughActiveDays(undefined, { now: NEW_ACCOUNT_NOW })).resolves.toBe(false);
        await expect(hasEnoughActiveDays(undefined, { userId: 'user-a', now: NEW_ACCOUNT_NOW })).resolves.toBe(true);
    });

    it('an established, activated account is past the gate on its first counted day', async () => {
        expect(ESTABLISHED_ACCOUNT_DAYS).toBe(14);
        const old = { userId: 'user-old', createdAt: '2026-05-01T10:00:00.000Z' };
        const now = Date.parse('2026-09-26T12:00:00.000Z');
        await recordActiveDay(old, new Date(2026, 8, 26, 12));
        // Not activated on this install: still counted like a new account.
        await expect(hasEnoughActiveDays(undefined, { now })).resolves.toBe(false);
        mockStorage['analytics:activated_v1'] = '2026-05-02T10:00:00.000Z';
        await expect(hasEnoughActiveDays(undefined, { now })).resolves.toBe(true);
        await expect(hasEnoughActiveDays(undefined, { userId: 'user-old', now })).resolves.toBe(true);
        // 13 days old is not established yet.
        await expect(hasEnoughActiveDays(undefined, { now: Date.parse(old.createdAt) + 13 * 24 * 3600 * 1000 })).resolves.toBe(false);
    });

    it('is closed with no recorded account', async () => {
        mockStorage['analytics:activated_v1'] = '2026-05-02T10:00:00.000Z';
        await expect(hasEnoughActiveDays()).resolves.toBe(false);
        await expect(getActiveDayCount()).resolves.toBe(0);
    });

    it('fails closed on a storage error', async () => {
        for (let i = 0; i < 5; i++) await recordActiveDay(A, new Date(2026, 8, 1 + i, 12));
        (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('io'));
        await expect(hasEnoughActiveDays(undefined, { now: NEW_ACCOUNT_NOW })).resolves.toBe(false);
        (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('io'));
        await expect(getActiveDayCount()).resolves.toBe(0);
    });

    it('treats corrupt storage as zero and recovers on the next open', async () => {
        mockStorage[activeDaysKey('user-a')] = 'not json';
        await expect(getActiveDayCount('user-a')).resolves.toBe(0);
        await recordActiveDay(A, new Date(2026, 8, 23, 12));
        await expect(getActiveDayCount()).resolves.toBe(1);
    });

    it('ignores junk entries', async () => {
        mockStorage[activeDaysKey('user-a')] = JSON.stringify(['2026-09-01', 7, 'yesterday', '2026-09-01']);
        await expect(getActiveDayCount('user-a')).resolves.toBe(1);
    });

    it('recordActiveDay never throws', async () => {
        (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
        await expect(recordActiveDay(A, new Date(2026, 8, 23))).resolves.toBeUndefined();
    });
});

describe('useInFirstDays', () => {
    const mockUseAuth = useAuth as jest.Mock;
    const created = '2026-09-20T12:00:00.000Z';
    const t0 = Date.parse(created);
    let appStateHandler: ((s: string) => void) | null = null;
    let nowSpy: jest.SpyInstance;

    beforeEach(() => {
        appStateHandler = null;
        jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: (s: string) => void) => {
            appStateHandler = h;
            return { remove: jest.fn() };
        }) as never);
        nowSpy = jest.spyOn(Date, 'now').mockReturnValue(t0 + 60_000);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('is true for a new account and false for an old or unknown one', () => {
        mockUseAuth.mockReturnValue({ user: { id: 'u1', created_at: created } });
        expect(renderHook(() => useInFirstDays()).result.current).toBe(true);
        mockUseAuth.mockReturnValue({ user: { id: 'u1', created_at: '2026-01-01T00:00:00.000Z' } });
        expect(renderHook(() => useInFirstDays()).result.current).toBe(false);
        mockUseAuth.mockReturnValue({ user: null });
        expect(renderHook(() => useInFirstDays()).result.current).toBe(false);
    });

    it('re-evaluates when the app becomes active, not on a timer', () => {
        mockUseAuth.mockReturnValue({ user: { id: 'u1', created_at: created } });
        const { result } = renderHook(() => useInFirstDays());
        expect(result.current).toBe(true);
        nowSpy.mockReturnValue(t0 + FIRST_DAYS_MS + 1);
        act(() => { appStateHandler?.('background'); });
        expect(result.current).toBe(true);
        act(() => { appStateHandler?.('active'); });
        expect(result.current).toBe(false);
    });

    it('answers a just-signed-up account in the first render that sees it, never a lagging false', () => {
        // The Face ID vault mounts on that render (app/_layout.tsx): a stale
        // false started it locked over the onboarding save screen.
        mockUseAuth.mockReturnValue({ user: null });
        const seen: boolean[] = [];
        const { rerender } = renderHook(() => {
            const value = useInFirstDays();
            seen.push(value);
            return value;
        });
        expect(seen).toEqual([false]);
        mockUseAuth.mockReturnValue({ user: { id: 'new', created_at: created } });
        rerender({});
        expect(seen.slice(1).length).toBeGreaterThan(0);
        expect(seen.slice(1)).not.toContain(false);
    });

    it('recomputes when created_at changes (sign-in to a different account)', () => {
        mockUseAuth.mockReturnValue({ user: { id: 'old', created_at: '2026-01-01T00:00:00.000Z' } });
        const { result, rerender } = renderHook(() => useInFirstDays());
        expect(result.current).toBe(false);
        mockUseAuth.mockReturnValue({ user: { id: 'new', created_at: created } });
        rerender({});
        expect(result.current).toBe(true);
    });
});
