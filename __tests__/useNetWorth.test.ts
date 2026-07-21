/* eslint-disable import/first */
/**
 * __tests__/useNetWorth.test.ts
 *
 * Coverage for the shared NetWorth hook (mirrors useCashflowSummary /
 * useCardInsights):
 *   - Idle state when userId is null (no fetch)
 *   - Cache hit returns cached data without re-invoking the function
 *   - Different window triggers a fresh fetch
 *   - Different userId triggers a fresh fetch
 *   - Cache expiry after 5 minutes triggers a fresh fetch (jest fake timers)
 *   - Error state preserves the previous successful data (do not clear on error)
 *   - {error} response path (function returns error envelope)
 *   - 402 / pro_required responses set the Pro gate state, not raw error text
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
    NetWorthResponse,
    NetWorthWindow,
    __resetNetWorthCacheForTests,
    isNetWorthAvailable,
    useNetWorth,
} from '../hooks/useNetWorth';
import { supabase } from '../lib/supabase';

const invokeMock = supabase.functions.invoke as jest.Mock;

function buildPayload(overrides: Partial<NetWorthResponse> = {}): NetWorthResponse {
    return {
        window: '30d',
        asOfDate: '2026-05-11',
        netWorthMinor: 1500000,
        liquidMinor: 2000000,
        debtMinor: 500000,
        currency: 'GBP',
        history: [
            { date: '2026-04-11', netWorthMinor: 1400000, liquidMinor: 1900000, debtMinor: 500000 },
            { date: '2026-05-11', netWorthMinor: 1500000, liquidMinor: 2000000, debtMinor: 500000 },
        ],
        change: {
            change7d: { fromMinor: 1480000, toMinor: 1500000, deltaMinor: 20000, deltaPct: 1.35 },
            change30d: { fromMinor: 1400000, toMinor: 1500000, deltaMinor: 100000, deltaPct: 7.14 },
            change90d: null,
        },
        breakdown: {
            liquid: [
                { institutionName: 'Monzo', accountName: 'Current', balanceMinor: 2000000, currency: 'GBP' },
            ],
            debt: [
                {
                    institutionName: 'Amex',
                    accountName: 'Gold',
                    balanceMinor: 500000,
                    currency: 'GBP',
                    limitMinor: 1000000,
                    utilization: 0.5,
                },
            ],
        },
        historyAvailable: true,
        ...overrides,
    };
}

beforeEach(() => {
    __resetNetWorthCacheForTests();
    invokeMock.mockReset();
    authState.current = { id: 'user-1' };
});

describe('useNetWorth', () => {
    it('returns idle state and does not fetch when the user is not logged in', async () => {
        authState.current = null;
        const { result } = renderHook(() => useNetWorth('30d'));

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
            useNetWorth('30d'),
        );

        await waitFor(() => expect(first.current.data).toEqual(payload));
        expect(invokeMock).toHaveBeenCalledTimes(1);

        // Unmount and re-render with the same key — should hit cache, no new invoke.
        unmountFirst();
        const { result: second } = renderHook(() => useNetWorth('30d'));
        await act(async () => {});

        expect(invokeMock).toHaveBeenCalledTimes(1);
        expect(second.current.data).toEqual(payload);
        expect(second.current.loading).toBe(false);
    });

    it('different window triggers a fresh fetch', async () => {
        const payload30 = buildPayload({ window: '30d' });
        const payload90 = buildPayload({ window: '90d' });
        invokeMock
            .mockResolvedValueOnce({ data: payload30, error: null })
            .mockResolvedValueOnce({ data: payload90, error: null });

        const { result, rerender } = renderHook(
            ({ w }: { w: NetWorthWindow }) => useNetWorth(w),
            { initialProps: { w: '30d' as NetWorthWindow } },
        );

        await waitFor(() => expect(result.current.data).toEqual(payload30));
        expect(invokeMock).toHaveBeenCalledTimes(1);

        rerender({ w: '90d' as NetWorthWindow });
        await waitFor(() => expect(result.current.data).toEqual(payload90));
        expect(invokeMock).toHaveBeenCalledTimes(2);
        expect(invokeMock).toHaveBeenLastCalledWith('net-worth', {
            body: { window: '90d' },
        });
    });

    it('different userId triggers a fresh fetch', async () => {
        const payloadA = buildPayload({ netWorthMinor: 100 });
        const payloadB = buildPayload({ netWorthMinor: 999 });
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
                return useNetWorth('30d');
            },
            { initialProps: { tick: 0 } },
        );
        await waitFor(() => expect(result.current.data).toEqual(payloadA));
        expect(invokeMock).toHaveBeenCalledTimes(1);

        // Swap user — same window, different cache key.
        authState.current = { id: 'user-B' };
        rerender({ tick: 1 });
        await waitFor(() => expect(result.current.data).toEqual(payloadB));
        expect(invokeMock).toHaveBeenCalledTimes(2);
    });

    it('cache expiry after 5 minutes triggers a fresh fetch', async () => {
        jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
        try {
            const payloadFresh = buildPayload({ netWorthMinor: 100 });
            const payloadAfter = buildPayload({ netWorthMinor: 999 });
            invokeMock
                .mockResolvedValueOnce({ data: payloadFresh, error: null })
                .mockResolvedValueOnce({ data: payloadAfter, error: null });

            const { result, unmount } = renderHook(() => useNetWorth('30d'));
            await waitFor(() => expect(result.current.data).toEqual(payloadFresh));
            expect(invokeMock).toHaveBeenCalledTimes(1);
            unmount();

            // Advance past the cache TTL.
            jest.setSystemTime(Date.now() + CACHE_TTL_MS + 1000);

            const { result: stale } = renderHook(() => useNetWorth('30d'));
            await waitFor(() => expect(stale.current.data).toEqual(payloadAfter));
            expect(invokeMock).toHaveBeenCalledTimes(2);
        } finally {
            jest.useRealTimers();
        }
    });

    it('error state preserves previously-successful data', async () => {
        const payload = buildPayload();
        invokeMock.mockResolvedValueOnce({ data: payload, error: null });

        const { result } = renderHook(() => useNetWorth('30d'));
        await waitFor(() => expect(result.current.data).toEqual(payload));

        // Force a refetch that throws.
        invokeMock.mockRejectedValueOnce(new Error('network down'));
        await act(async () => {
            await result.current.refetch();
        });

        expect(result.current.error).toBe('network down');
        // Data must NOT be cleared.
        expect(result.current.data).toEqual(payload);
    });

    it('{error} response path surfaces error message without clearing data', async () => {
        const payload = buildPayload();
        invokeMock.mockResolvedValueOnce({ data: payload, error: null });

        const { result } = renderHook(() => useNetWorth('30d'));
        await waitFor(() => expect(result.current.data).toEqual(payload));

        invokeMock.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
        await act(async () => {
            await result.current.refetch();
        });

        expect(result.current.error).toBe('boom');
        expect(result.current.data).toEqual(payload);
    });

    it('classifies Pro-required function errors without surfacing raw text', async () => {
        invokeMock.mockResolvedValueOnce({
            data: null,
            error: { status: 402, code: 'pro_required', message: 'Edge Function returned a non-2xx status code' },
        });

        const { result } = renderHook(() => useNetWorth('30d'));

        await waitFor(() => expect(result.current.proRequired).toBe(true));
        expect(result.current.error).toBeNull();
        expect(result.current.loading).toBe(false);
        expect(result.current.data).toBeNull();
    });

    it('exports isNetWorthAvailable that treats zero-account coverage as unavailable', () => {
        const payload = buildPayload({
            netWorthMinor: 0,
            liquidMinor: 0,
            debtMinor: 0,
            coverage: {
                accountCount: 0,
                includedAccountCount: 0,
                excludedAccountCount: 0,
                latestSyncedAt: null,
                historyComplete: false,
            },
        });
        expect(isNetWorthAvailable(payload)).toBe(false);
        expect(isNetWorthAvailable(buildPayload())).toBe(true);
    });
});
