/**
 * __tests__/useCashflowSummary.test.ts
 *
 * Coverage for the shared CashflowSummary hook (mirrors useCardInsights):
 *   - Idle state when userId is null (no fetch)
 *   - Cache hit returns cached data without re-invoking the function
 *   - Different cycle triggers a fresh fetch
 *   - Different userId triggers a fresh fetch
 *   - Cache expiry after 5 minutes triggers a fresh fetch (jest fake timers)
 *   - Error state preserves the previous successful data (do not clear on error)
 *   - Thrown exception preserves previous data too
 *
 * The mock for supabase.functions.invoke lives at module-load and is shared
 * across cases — the cache is reset between tests via the test-only export.
 */

jest.mock('../lib/supabase', () => ({
    supabase: {
        functions: { invoke: jest.fn() },
    },
}));

// Mock useAuth — driven by a mutable holder so individual tests can flip
// the active user (or set it to null for the idle case).
const authState: { current: { id: string } | null } = { current: { id: 'user-1' } };
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: authState.current }),
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import {
    CACHE_TTL_MS,
    CashflowSummary,
    __resetCashflowSummaryCacheForTests,
    useCashflowSummary,
} from '../hooks/useCashflowSummary';
import { supabase } from '../lib/supabase';

const invokeMock = supabase.functions.invoke as jest.Mock;

function buildPayload(overrides: Partial<CashflowSummary> = {}): CashflowSummary {
    return {
        cycle: 'current',
        cycleStart: '2026-05-01',
        cycleEnd: '2026-05-31',
        daysElapsed: 10,
        daysRemaining: 21,
        income: { expectedMinor: 300000, actualMinor: 300000, deltaMinor: 0 },
        expenses: {
            totalMinor: 120000,
            byCategory: [{ category: 'Food', spendMinor: 50000, pct: 41 }],
            dailyAvgMinor: 12000,
            largestMerchants: [{ name: 'Tesco', spendMinor: 20000, count: 5 }],
        },
        subscriptions: {
            monthlyEstMinor: 4000,
            dueThisCycle: [],
        },
        comparison: {
            previousIncomeMinor: 290000,
            previousExpensesMinor: 110000,
            expensesDeltaPct: 9,
            topGrowingCategory: { category: 'Food', deltaPct: 22 },
        },
        safeToSpendPerDayMinor: 8000,
        ...overrides,
    };
}

beforeEach(() => {
    __resetCashflowSummaryCacheForTests();
    invokeMock.mockReset();
    authState.current = { id: 'user-1' };
});

describe('useCashflowSummary', () => {
    it('returns idle state and does not fetch when the user is not logged in', async () => {
        authState.current = null;
        const { result } = renderHook(() => useCashflowSummary('current'));

        // Microtask flush
        await act(async () => {});

        expect(invokeMock).not.toHaveBeenCalled();
        expect(result.current.data).toBeNull();
        expect(result.current.loading).toBe(false);
        expect(result.current.error).toBeNull();
    });

    it('cache hit returns cached data without re-invoking the function', async () => {
        const payload = buildPayload();
        invokeMock.mockResolvedValueOnce({ data: payload, error: null });

        const { result: first, unmount: unmountFirst } = renderHook(() =>
            useCashflowSummary('current'),
        );

        await waitFor(() => expect(first.current.data).toEqual(payload));
        expect(invokeMock).toHaveBeenCalledTimes(1);

        // Unmount and re-render with the same key — should hit cache, no new invoke.
        unmountFirst();
        const { result: second } = renderHook(() => useCashflowSummary('current'));
        await act(async () => {});

        expect(invokeMock).toHaveBeenCalledTimes(1);
        expect(second.current.data).toEqual(payload);
        expect(second.current.loading).toBe(false);
    });

    it('different cycle triggers a fresh fetch', async () => {
        const payloadCurrent = buildPayload({ cycle: 'current' });
        const payloadPrevious = buildPayload({ cycle: 'previous', cycleStart: '2026-04-01' });
        invokeMock
            .mockResolvedValueOnce({ data: payloadCurrent, error: null })
            .mockResolvedValueOnce({ data: payloadPrevious, error: null });

        const { result, rerender } = renderHook(
            ({ c }: { c: 'current' | 'previous' }) => useCashflowSummary(c),
            { initialProps: { c: 'current' as const } },
        );

        await waitFor(() => expect(result.current.data).toEqual(payloadCurrent));
        expect(invokeMock).toHaveBeenCalledTimes(1);

        rerender({ c: 'previous' as const });
        await waitFor(() => expect(result.current.data).toEqual(payloadPrevious));
        expect(invokeMock).toHaveBeenCalledTimes(2);
        expect(invokeMock).toHaveBeenLastCalledWith('cashflow-summary', {
            body: { cycle: 'previous' },
        });
    });

    it('different userId triggers a fresh fetch', async () => {
        const payloadA = buildPayload({ expenses: { ...buildPayload().expenses, totalMinor: 100 } });
        const payloadB = buildPayload({ expenses: { ...buildPayload().expenses, totalMinor: 999 } });
        invokeMock
            .mockResolvedValueOnce({ data: payloadA, error: null })
            .mockResolvedValueOnce({ data: payloadB, error: null });

        authState.current = { id: 'user-A' };
        const { result, rerender } = renderHook(
            ({ tick }: { tick: number }) => {
                // `tick` is a no-op prop solely to force a re-render after
                // the mocked `authState.current` flips. Inside the hook we
                // just read whatever `useAuth()` returns.
                void tick;
                return useCashflowSummary('current');
            },
            { initialProps: { tick: 0 } },
        );
        await waitFor(() => expect(result.current.data).toEqual(payloadA));
        expect(invokeMock).toHaveBeenCalledTimes(1);

        // Swap user — same cycle, different cache key.
        authState.current = { id: 'user-B' };
        rerender({ tick: 1 });
        await waitFor(() => expect(result.current.data).toEqual(payloadB));
        expect(invokeMock).toHaveBeenCalledTimes(2);
    });

    it('cache expiry after 5 minutes triggers a fresh fetch', async () => {
        jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
        try {
            const payloadFresh = buildPayload({
                expenses: { ...buildPayload().expenses, totalMinor: 100 },
            });
            const payloadAfter = buildPayload({
                expenses: { ...buildPayload().expenses, totalMinor: 999 },
            });
            invokeMock
                .mockResolvedValueOnce({ data: payloadFresh, error: null })
                .mockResolvedValueOnce({ data: payloadAfter, error: null });

            const { result, unmount } = renderHook(() => useCashflowSummary('current'));
            await waitFor(() => expect(result.current.data).toEqual(payloadFresh));
            expect(invokeMock).toHaveBeenCalledTimes(1);
            unmount();

            // Advance past the cache TTL.
            jest.setSystemTime(Date.now() + CACHE_TTL_MS + 1000);

            const { result: stale } = renderHook(() => useCashflowSummary('current'));
            await waitFor(() => expect(stale.current.data).toEqual(payloadAfter));
            expect(invokeMock).toHaveBeenCalledTimes(2);
        } finally {
            jest.useRealTimers();
        }
    });

    it('error state preserves previously-successful data', async () => {
        const payload = buildPayload();
        invokeMock.mockResolvedValueOnce({ data: payload, error: null });

        const { result } = renderHook(() => useCashflowSummary('current'));
        await waitFor(() => expect(result.current.data).toEqual(payload));

        // Force a refetch that errors.
        invokeMock.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
        await act(async () => {
            await result.current.refetch();
        });

        expect(result.current.error).toBe('boom');
        // Data must NOT be cleared.
        expect(result.current.data).toEqual(payload);
    });

    it('error state preserves previous data on a thrown exception too', async () => {
        const payload = buildPayload();
        invokeMock.mockResolvedValueOnce({ data: payload, error: null });

        const { result } = renderHook(() => useCashflowSummary('current'));
        await waitFor(() => expect(result.current.data).toEqual(payload));

        invokeMock.mockRejectedValueOnce(new Error('network down'));
        await act(async () => {
            await result.current.refetch();
        });

        expect(result.current.error).toBe('network down');
        expect(result.current.data).toEqual(payload);
    });
});
