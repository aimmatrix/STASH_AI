/**
 * __tests__/useCardInsights.test.ts
 *
 * Coverage for the shared CardInsights hook:
 *   - Cache hit returns cached data without invoking the function again
 *   - Different bankAccountId triggers a fresh fetch
 *   - Different window triggers a fresh fetch
 *   - Cache expiry after 5 minutes triggers a fresh fetch (jest fake timers)
 *   - Error state preserves the previous successful data (do not clear on error)
 *
 * The mock for supabase.functions.invoke lives at module-load and is shared
 * across cases — the cache is reset between tests via the test-only export.
 */

jest.mock('../lib/supabase', () => ({
    supabase: {
        functions: { invoke: jest.fn() },
    },
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import {
    CACHE_TTL_MS,
    CardInsights,
    __resetCardInsightsCacheForTests,
    useCardInsights,
} from '../hooks/useCardInsights';
import { supabase } from '../lib/supabase';

const invokeMock = supabase.functions.invoke as jest.Mock;

function buildPayload(overrides: Partial<CardInsights> = {}): CardInsights {
    return {
        window: '30d',
        totalSpendMinor: 12345,
        transactionCount: 10,
        avgDailySpendMinor: 411,
        categoryBreakdown: [{ category: 'Food', spendMinor: 5000, pct: 40 }],
        topMerchants: [{ name: 'Tesco', spendMinor: 2000, count: 4 }],
        largestTransactions: [],
        utilizationTrend: [{ date: '2026-05-10', ratio: 0.42 }],
        statementDelta: null,
        ...overrides,
    };
}

beforeEach(() => {
    __resetCardInsightsCacheForTests();
    invokeMock.mockReset();
});

describe('useCardInsights', () => {
    it('returns idle state and does not fetch when bankAccountId is null/undefined', async () => {
        const { result } = renderHook(() => useCardInsights(null, '30d'));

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
            useCardInsights('card-1', '30d'),
        );

        await waitFor(() => expect(first.current.data).toEqual(payload));
        expect(invokeMock).toHaveBeenCalledTimes(1);

        // Unmount and re-render with the same key — should hit cache, no new invoke.
        unmountFirst();
        const { result: second } = renderHook(() => useCardInsights('card-1', '30d'));
        await act(async () => {});

        expect(invokeMock).toHaveBeenCalledTimes(1);
        expect(second.current.data).toEqual(payload);
        expect(second.current.loading).toBe(false);
    });

    it('different bankAccountId triggers a fresh fetch', async () => {
        const payloadA = buildPayload({ totalSpendMinor: 100 });
        const payloadB = buildPayload({ totalSpendMinor: 999 });
        invokeMock
            .mockResolvedValueOnce({ data: payloadA, error: null })
            .mockResolvedValueOnce({ data: payloadB, error: null });

        const { result, rerender } = renderHook(
            ({ id }: { id: string }) => useCardInsights(id, '30d'),
            { initialProps: { id: 'card-A' } },
        );

        await waitFor(() => expect(result.current.data).toEqual(payloadA));
        expect(invokeMock).toHaveBeenCalledTimes(1);

        rerender({ id: 'card-B' });
        await waitFor(() => expect(result.current.data).toEqual(payloadB));
        expect(invokeMock).toHaveBeenCalledTimes(2);
        expect(invokeMock).toHaveBeenLastCalledWith('card-insights', {
            body: { bankAccountId: 'card-B', window: '30d' },
        });
    });

    it('different window triggers a fresh fetch', async () => {
        const payload30 = buildPayload({ window: '30d', totalSpendMinor: 100 });
        const payload90 = buildPayload({ window: '90d', totalSpendMinor: 300 });
        invokeMock
            .mockResolvedValueOnce({ data: payload30, error: null })
            .mockResolvedValueOnce({ data: payload90, error: null });

        const { result, rerender } = renderHook(
            ({ w }: { w: '30d' | '90d' }) => useCardInsights('card-1', w),
            { initialProps: { w: '30d' as const } },
        );

        await waitFor(() => expect(result.current.data).toEqual(payload30));
        expect(invokeMock).toHaveBeenCalledTimes(1);

        rerender({ w: '90d' as const });
        await waitFor(() => expect(result.current.data).toEqual(payload90));
        expect(invokeMock).toHaveBeenCalledTimes(2);
        expect(invokeMock).toHaveBeenLastCalledWith('card-insights', {
            body: { bankAccountId: 'card-1', window: '90d' },
        });
    });

    it('cache expiry after 5 minutes triggers a fresh fetch', async () => {
        jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
        try {
            const payloadFresh = buildPayload({ totalSpendMinor: 100 });
            const payloadAfter = buildPayload({ totalSpendMinor: 999 });
            invokeMock
                .mockResolvedValueOnce({ data: payloadFresh, error: null })
                .mockResolvedValueOnce({ data: payloadAfter, error: null });

            const { result, unmount } = renderHook(() => useCardInsights('card-1', '30d'));
            await waitFor(() => expect(result.current.data).toEqual(payloadFresh));
            expect(invokeMock).toHaveBeenCalledTimes(1);
            unmount();

            // Advance past the cache TTL.
            jest.setSystemTime(Date.now() + CACHE_TTL_MS + 1000);

            const { result: stale } = renderHook(() => useCardInsights('card-1', '30d'));
            await waitFor(() => expect(stale.current.data).toEqual(payloadAfter));
            expect(invokeMock).toHaveBeenCalledTimes(2);
        } finally {
            jest.useRealTimers();
        }
    });

    it('error state preserves previously-successful data', async () => {
        const payload = buildPayload();
        invokeMock.mockResolvedValueOnce({ data: payload, error: null });

        const { result } = renderHook(() => useCardInsights('card-1', '30d'));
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

        const { result } = renderHook(() => useCardInsights('card-1', '30d'));
        await waitFor(() => expect(result.current.data).toEqual(payload));

        invokeMock.mockRejectedValueOnce(new Error('network down'));
        await act(async () => {
            await result.current.refetch();
        });

        expect(result.current.error).toBe('network down');
        expect(result.current.data).toEqual(payload);
    });
});
