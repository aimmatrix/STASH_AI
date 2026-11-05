// Home's side of the catch-up (hooks/useCatchUp.ts, components/CatchUpRow.tsx): the row's state from
// today's check-in facts, a pending open request taken on mount (cold-start reminder tap), a live open
// request, refresh on a check-in change, today's reminder stood down once after a qualifying
// check-in, and the flag-off guarantee (nothing read, nothing subscribed, nothing drawn).

process.env.TZ = 'Europe/London';

import React from 'react';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';
import { CatchUpRow } from '../components/CatchUpRow';
import { completionFromFacts, useCatchUp } from '../hooks/useCatchUp';
import { requestCatchUpOpen, takeCatchUpOpenRequest } from '../lib/catchUpEvents';
import type { CheckInFact } from '../lib/checkIns';
import { localDayKey } from '../lib/firstDaysGate';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn() }, from: jest.fn() } }));
const mockFlag = { on: true };
jest.mock('../lib/featureFlags', () => ({ isLoggingCatchUpEnabled: jest.fn(() => mockFlag.on) }));
const mockLoadFacts = jest.fn();
let mockChanged: ((e: { userId: string }) => void) | null = null;
const mockOnChanged = jest.fn((listener: (e: { userId: string }) => void) => {
    mockChanged = listener;
    return () => { mockChanged = null; };
});
jest.mock('../lib/checkIns', () => ({
    loadCheckInFacts: (...a: unknown[]) => mockLoadFacts(...a),
    onCheckInChanged: (l: (e: { userId: string }) => void) => mockOnChanged(l),
}));
const mockCancelReminder = jest.fn(async () => undefined);
jest.mock('../lib/loggingReminder', () => ({ cancelTodaysLoggingReminder: (...a: unknown[]) => mockCancelReminder(...(a as [])) }));

const TODAY = localDayKey(new Date());
const fact = (over: Partial<CheckInFact> = {}): CheckInFact => ({
    opId: 'op-1',
    userId: 'u1',
    kind: 'no_spend',
    creditDay: TODAY,
    targetDay: TODAY,
    timeZone: 'Europe/London',
    capturedAt: new Date().toISOString(),
    undoneAt: null,
    syncState: 'synced',
    ...over,
});

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
    mockFlag.on = true;
    mockChanged = null;
    jest.clearAllMocks();
    takeCatchUpOpenRequest(); // drain anything a previous test left pending
    mockLoadFacts.mockResolvedValue([]);
});

describe('useCatchUp: the row', () => {
    it('reads today\'s facts once, then reports open (no flicker before ready)', async () => {
        const { result } = renderHook(() => useCatchUp({ userId: 'u1', transactions: [] }));
        expect(result.current.enabled).toBe(true);
        expect(result.current.ready).toBe(false);
        await flush();
        expect(result.current.ready).toBe(true);
        expect(result.current.rowState).toBe('open');
        expect(mockLoadFacts).toHaveBeenCalledWith('u1', { fromDay: TODAY, toDay: TODAY });
    });

    it('becomes done after a qualifying check-in, and refreshes when the facts change', async () => {
        const { result } = renderHook(() => useCatchUp({ userId: 'u1', transactions: [] }));
        await flush();
        expect(result.current.rowState).toBe('open');
        mockLoadFacts.mockResolvedValue([fact()]);
        await act(async () => { mockChanged?.({ userId: 'u1' }); await Promise.resolve(); });
        await flush();
        expect(result.current.rowState).toBe('done');
    });

    it('ignores another account\'s change and a balance check on its own', async () => {
        mockLoadFacts.mockResolvedValue([fact({ kind: 'balance_checked', targetDay: null })]);
        const { result } = renderHook(() => useCatchUp({ userId: 'u1', transactions: [] }));
        await flush();
        expect(result.current.rowState).toBe('open');
        const calls = mockLoadFacts.mock.calls.length;
        await act(async () => { mockChanged?.({ userId: 'someone-else' }); await Promise.resolve(); });
        expect(mockLoadFacts.mock.calls.length).toBe(calls);
    });

    it('stands today\'s reminder down once, through the reminder module\'s own function', async () => {
        mockLoadFacts.mockResolvedValue([fact({ kind: 'expense_saved', targetDay: null })]);
        const { result } = renderHook(() => useCatchUp({ userId: 'u1', transactions: [] }));
        await flush();
        expect(result.current.rowState).toBe('done');
        expect(mockCancelReminder).toHaveBeenCalledTimes(1);
        expect(mockCancelReminder).toHaveBeenCalledWith('u1');
        await act(async () => { mockChanged?.({ userId: 'u1' }); await Promise.resolve(); });
        await flush();
        expect(mockCancelReminder).toHaveBeenCalledTimes(1);
    });
});

describe('useCatchUp: opening the sheet', () => {
    it('takes a request made before Home mounted (a cold-start reminder tap)', async () => {
        requestCatchUpOpen({ entry: 'reminder' });
        const { result } = renderHook(() => useCatchUp({ userId: 'u1', transactions: [] }));
        await flush();
        expect(result.current.visible).toBe(true);
        expect(result.current.entry).toBe('reminder');
        expect(result.current.day).toBe(TODAY);
        // Taken once: a remount does not reopen it.
        expect(takeCatchUpOpenRequest()).toBeNull();
    });

    it('opens on a live request, keeping a late reminder\'s own day', async () => {
        const { result } = renderHook(() => useCatchUp({ userId: 'u1', transactions: [] }));
        await flush();
        expect(result.current.visible).toBe(false);
        act(() => { requestCatchUpOpen({ entry: 'freshness_line' }); });
        expect(result.current.visible).toBe(true);
        expect(result.current.entry).toBe('freshness_line');
        act(() => result.current.close());
        expect(result.current.visible).toBe(false);
        act(() => { requestCatchUpOpen({ entry: 'reminder', day: '2026-11-02' }); });
        expect(result.current.day).toBe('2026-11-02');
    });

    it('the Home row opens it; "Add more" opens the default state even when today is done', async () => {
        mockLoadFacts.mockResolvedValue([fact()]);
        const { result } = renderHook(() => useCatchUp({ userId: 'u1', transactions: [] }));
        await flush();
        act(() => result.current.open('home_row', { addMore: true }));
        expect(result.current.visible).toBe(true);
        expect(result.current.initialCompletion).toBeNull();
    });

    it('a reminder tap after the catch-up was done opens on what was done, not a second ask', async () => {
        mockLoadFacts.mockResolvedValue([
            fact({ opId: 'a', kind: 'expense_saved', targetDay: null }),
            fact({ opId: 'b', kind: 'expense_saved', targetDay: null, capturedAt: new Date(Date.now() + 1000).toISOString() }),
        ]);
        const { result } = renderHook(() => useCatchUp({ userId: 'u1', transactions: [] }));
        await flush();
        act(() => { requestCatchUpOpen({ entry: 'reminder' }); });
        expect(result.current.initialCompletion).toEqual({ kind: 'expense_saved', count: 2, sync: 'synced' });
    });

    it('knows whether real spending is logged for the day, and whether Home has loaded at all', async () => {
        const created_at = new Date().toISOString();
        const { result, rerender } = renderHook(
            (p: { tx: any }) => useCatchUp({ userId: 'u1', transactions: p.tx }),
            { initialProps: { tx: null as any } },
        );
        await flush();
        expect(result.current.spendingKnown).toBe(false);
        expect(result.current.hasSpending).toBe(false);
        rerender({ tx: [{ amount: -3.2, created_at, merchant: 'Coffee' }] });
        expect(result.current.spendingKnown).toBe(true);
        expect(result.current.hasSpending).toBe(true);
    });
});

describe('completionFromFacts', () => {
    it('only no_spend/up_to_date can be undone from the sheet; a no-spend for another date is not this day\'s', () => {
        expect(completionFromFacts([fact()], TODAY)).toEqual({ kind: 'no_spend', opId: 'op-1', sync: 'synced' });
        expect(completionFromFacts([fact({ targetDay: '2026-11-01' })], TODAY)).toBeNull();
        expect(completionFromFacts([fact({ kind: 'scan_reviewed', targetDay: null })], TODAY))
            .toEqual({ kind: 'scan_reviewed', sync: 'synced' });
    });
});

describe('useCatchUp: flag off', () => {
    it('reads nothing, subscribes to nothing, ignores open requests and stays inert', async () => {
        mockFlag.on = false;
        requestCatchUpOpen({ entry: 'reminder' });
        const { result } = renderHook(() => useCatchUp({ userId: 'u1', transactions: [] }));
        await flush();
        expect(result.current.enabled).toBe(false);
        expect(result.current.ready).toBe(false);
        expect(result.current.visible).toBe(false);
        act(() => result.current.open('home_row'));
        expect(result.current.visible).toBe(false);
        expect(mockLoadFacts).not.toHaveBeenCalled();
        expect(mockOnChanged).not.toHaveBeenCalled();
        expect(mockCancelReminder).not.toHaveBeenCalled();
    });
});

describe('CatchUpRow', () => {
    it('is a navigation row ending in a chevron while today is open', () => {
        const onPress = jest.fn();
        const { getByTestId, queryByTestId } = render(<CatchUpRow state="open" onPress={onPress} />);
        expect(queryByTestId('catch-up-row-done')).toBeNull();
        fireEvent.press(getByTestId('catch-up-row'));
        expect(onPress).toHaveBeenCalledTimes(1);
        expect(getByTestId('catch-up-row').props.accessibilityRole).toBe('button');
    });

    it('is a quiet status with Add more once today is done', () => {
        const onPress = jest.fn();
        const { getByTestId, queryByTestId, getByText } = render(<CatchUpRow state="done" onPress={onPress} />);
        expect(queryByTestId('catch-up-row')).toBeNull();
        expect(getByText('Today’s catch-up done')).toBeTruthy();
        fireEvent.press(getByTestId('catch-up-row-add-more'));
        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('flag off draws nothing', () => {
        mockFlag.on = false;
        expect(render(<CatchUpRow state="open" onPress={jest.fn()} />).toJSON()).toBeNull();
        expect(render(<CatchUpRow state="done" onPress={jest.fn()} />).toJSON()).toBeNull();
    });
});
