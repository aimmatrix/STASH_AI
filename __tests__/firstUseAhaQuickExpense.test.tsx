/**
 * The day-1 aha through the floating Add expense / Quick Expense path (E2).
 *
 * Quick Expense is an overlay mounted at the app root (app/_layout.tsx), so Home does NOT lose and regain
 * focus around it: nothing re-reads the device records, the plan is recomputed in place, and the spending
 * reaches useFirstUse only as `loggedSince` going from 0 to 1. The scanner is different (a route: Home
 * refocuses and re-reads). The line "£45.83 → £42.93 a day" has to come out of both.
 *
 * These drive useFirstUse with exactly the inputs Home produces on that path.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';

const mockFocusFns = new Set<() => void | (() => void)>();
jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (fn: () => void | (() => void)) => {
        const R = jest.requireActual('react');
        R.useEffect(() => { mockFocusFns.add(fn); const cleanup = fn(); return () => { mockFocusFns.delete(fn); if (typeof cleanup === 'function') cleanup(); }; }, [fn]);
    },
}));
const focusAgain = async () => { await act(async () => { Array.from(mockFocusFns).forEach((fn) => fn()); await Promise.resolve(); }); };
jest.mock('../components/dashboard/RemindersOffBanner', () => ({ readNotificationAsk: async () => 'ask' }));
jest.mock('../lib/loggingReminder', () => ({ loadLoggingReminder: async () => null }));
const mockAnalytics: Record<string, jest.Mock> = {};
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: (_t, key: string) => (mockAnalytics[key] ??= jest.fn()) }) }));

import { useFirstUse, type UseFirstUseInput } from '../hooks/useFirstUse';
import { readFirstUse, readFirstUseSettled, snapshotDailyBefore, updateFirstUse } from '../lib/plan/firstUse';
import { markPlanHome } from '../lib/plan/planHome';

const SAVED_AT = '2026-10-25T09:00:00.000Z';
const SAVED = Date.parse(SAVED_AT);
const MIN = 60_000;
const LOADING = { status: 'loading' as const, flow: 'vnext' as const, kind: 'missing' as const, daily: null, billsUnknown: false, estimatedBills: false };
const plan = (daily: number) => ({ status: 'ready' as const, flow: 'vnext' as const, kind: 'estimate' as const, daily, billsUnknown: false, estimatedBills: false });
let clock = SAVED + 10 * MIN;
const input = (over: Partial<UseFirstUseInput> = {}): UseFirstUseInput => ({
    userId: 'u1', plan: plan(45.83), isOnline: true, scan: { loading: false, canScan: true }, loggedSince: 0, now: () => clock, ...over,
});

beforeEach(async () => {
    jest.clearAllMocks();
    mockFocusFns.clear();
    await AsyncStorage.clear();
    clock = SAVED + 10 * MIN;
    await markPlanHome({ userId: 'u1', endDate: '2026-11-06', dateMode: 'date', savedAt: SAVED_AT, flow: 'vnext' });
});

/** A fresh account's first Home visit: the plan is still loading when Home mounts, then reads 45.83 a day. */
async function firstVisit() {
    const hook = renderHook((p: UseFirstUseInput) => useFirstUse(p), { initialProps: input({ plan: LOADING }) });
    await waitFor(() => expect(hook.result.current.reminderAsk).toBe('ask'));
    clock += MIN;
    hook.rerender(input());
    await waitFor(async () => expect((await readFirstUse('u1')).dailyBefore).toBe(45.83));
    await waitFor(() => expect(hook.result.current.eligible).toBe(true));
    return hook;
}

describe('E2: the aha after the floating Add expense / Quick Expense', () => {
    it('shows 45.83 -> 42.93 when the expense arrives, then the plan is recomputed (no refocus, plan loaded after Home mounted)', async () => {
        const hook = await firstVisit();
        expect(hook.result.current.mode).toBe('scan');
        expect(hook.result.current.aha).toBeNull();

        // Quick Expense saved £34.80: Home's feed shows the row first...
        clock += 5 * MIN;
        hook.rerender(input({ loggedSince: 1 }));
        await waitFor(() => expect(hook.result.current.mode).toBe('done'));
        // ...then the plan reads the new wallet.
        clock += 2_000;
        hook.rerender(input({ loggedSince: 1, plan: plan(42.93) }));
        await waitFor(() => expect(hook.result.current.aha).toEqual({ before: 45.83, after: 42.93 }));
        expect(hook.result.current.justCompleted).toBe(true);
        expect(hook.result.current.action).toMatchObject({ kind: 'manual', count: 1 });
        // The disk keeps the "before"; the "after" never replaced it.
        expect((await readFirstUse('u1')).dailyBefore).toBe(45.83);
    });

    it('shows it when the plan is recomputed before the feed shows the row', async () => {
        const hook = await firstVisit();
        clock += 5 * MIN;
        hook.rerender(input({ plan: plan(42.93) }));
        await act(async () => { await Promise.resolve(); });
        expect(hook.result.current.aha).toBeNull(); // no action yet: nothing to say
        clock += 1_000;
        hook.rerender(input({ plan: plan(42.93), loggedSince: 1 }));
        await waitFor(() => expect(hook.result.current.aha).toEqual({ before: 45.83, after: 42.93 }));
    });

    it('shows it when the row and the plan arrive in the same render', async () => {
        const hook = await firstVisit();
        clock += 5 * MIN;
        hook.rerender(input({ plan: plan(42.93), loggedSince: 1 }));
        await waitFor(() => expect(hook.result.current.aha).toEqual({ before: 45.83, after: 42.93 }));
    });

    // The real cold start: Home mounts and gains focus while the plan is still loading (usePlanWeek always starts
    // there), so a snapshot that is only tried at the moment of focus gain is skipped, and nothing took it once the
    // plan was ready. The figure on disk was yesterday's, so today's first expense got no line.
    it('a later day\'s visit re-takes the "before" when the plan becomes ready, not only at the moment of focus', async () => {
        const yesterday = '2026-10-24T09:00:00.000Z';
        await updateFirstUse('u1', { homeSeenAt: yesterday, dailyBefore: 44, dailyBeforeAt: yesterday });
        const hook = renderHook((p: UseFirstUseInput) => useFirstUse(p), { initialProps: input({ plan: LOADING }) });
        await waitFor(() => expect(hook.result.current.reminderAsk).toBe('ask'));
        clock += MIN;
        hook.rerender(input()); // today the plan reads 45.83
        await waitFor(async () => expect((await readFirstUse('u1')).dailyBefore).toBe(45.83));
        expect((await readFirstUse('u1')).dailyBeforeAt).toBe(new Date(clock).toISOString());
        clock += 5 * MIN;
        hook.rerender(input({ plan: plan(42.93), loggedSince: 1 }));
        await waitFor(() => expect(hook.result.current.aha).toEqual({ before: 45.83, after: 42.93 }));
    });

    it('takes the figure once per visit: the plan moving afterwards, with no new focus, is never a new "before"', async () => {
        const hook = await firstVisit();
        clock += 5 * MIN;
        hook.rerender(input({ plan: plan(44) })); // drift, a bill added...
        await act(async () => { await Promise.resolve(); });
        expect((await readFirstUse('u1')).dailyBefore).toBe(45.83);
        hook.rerender(input({ plan: plan(42.93), loggedSince: 1 }));
        await waitFor(() => expect(hook.result.current.aha).toEqual({ before: 45.83, after: 42.93 }));
    });

    it('does not take a "before" once spending exists, even if the plan only becomes ready afterwards', async () => {
        const hook = renderHook((p: UseFirstUseInput) => useFirstUse(p), { initialProps: input({ plan: LOADING }) });
        await waitFor(() => expect(hook.result.current.reminderAsk).toBe('ask'));
        hook.rerender(input({ plan: LOADING, loggedSince: 1 }));
        await waitFor(() => expect(hook.result.current.mode).toBe('done'));
        hook.rerender(input({ plan: plan(42.93), loggedSince: 1 }));
        await act(async () => { await Promise.resolve(); });
        expect((await readFirstUse('u1')).dailyBefore).toBeUndefined();
        expect(hook.result.current.aha).toBeNull();
    });

    it('works when Home mounted with the plan already read, and when the person came back to Home first', async () => {
        const hook = renderHook((p: UseFirstUseInput) => useFirstUse(p), { initialProps: input() });
        await waitFor(async () => expect((await readFirstUse('u1')).dailyBefore).toBe(45.83));
        await focusAgain();
        clock += 5 * MIN;
        hook.rerender(input({ plan: plan(42.93), loggedSince: 1 }));
        await waitFor(() => expect(hook.result.current.aha).toEqual({ before: 45.83, after: 42.93 }));
    });

    it('the first-use card\'s own "Enter an expense instead" is the same path and gets the same line', async () => {
        // Home opens the same overlay for the card's manual link (openLogSheet('first_use')); only loggedSince tells.
        const hook = await firstVisit();
        clock += 3 * MIN;
        hook.rerender(input({ plan: plan(42.93), loggedSince: 2 }));
        await waitFor(() => expect(hook.result.current.aha).toEqual({ before: 45.83, after: 42.93 }));
        expect(hook.result.current.action).toMatchObject({ kind: 'manual', count: 2 });
    });

    it('the scanner path still works: the action is written while Home is away, and Home refocuses', async () => {
        const hook = await firstVisit();
        clock += 5 * MIN;
        await updateFirstUse('u1', { firstAction: { kind: 'scan', count: 3, alreadyCounted: 0, balanceAfter: 400, at: new Date(clock).toISOString() } });
        clock += 1_000;
        hook.rerender(input({ plan: plan(42.93) }));
        await focusAgain();
        await waitFor(() => expect(hook.result.current.mode).toBe('done'));
        expect(hook.result.current.aha).toEqual({ before: 45.83, after: 42.93 });
    });

    it('says nothing when the "before" was taken on an earlier local day (the calendar moved the number, not the spending)', async () => {
        await updateFirstUse('u1', { homeSeenAt: '2026-10-24T09:00:00.000Z', dailyBefore: 45.83, dailyBeforeAt: '2026-10-24T09:00:00.000Z' });
        const hook = renderHook((p: UseFirstUseInput) => useFirstUse(p), { initialProps: input({ plan: plan(45.83), loggedSince: 1 }) });
        await waitFor(() => expect(hook.result.current.mode).toBe('done'));
        hook.rerender(input({ plan: plan(42.93), loggedSince: 1 }));
        await act(async () => { await Promise.resolve(); });
        expect(hook.result.current.aha).toBeNull();
    });
});

describe('readFirstUseSettled (what a reload must see)', () => {
    it('waits for the writes already queued, so a reload never hands Home an older picture than it just merged', async () => {
        const NOW = '2026-10-25T09:10:00.000Z';
        const write = snapshotDailyBefore('u1', 45.83, NOW);
        const action = updateFirstUse('u1', { firstAction: { kind: 'manual', count: 1, alreadyCounted: 0, balanceAfter: null, at: NOW } });
        // Started in the same tick as the two writes: it still sees both.
        const settled = await readFirstUseSettled('u1');
        expect(settled).toMatchObject({ dailyBefore: 45.83, dailyBeforeAt: NOW, firstAction: { kind: 'manual', count: 1 } });
        await Promise.all([write, action]);
    });
});
