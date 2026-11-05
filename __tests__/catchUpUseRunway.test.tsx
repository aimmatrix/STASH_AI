// hooks/useRunway.ts with the logging habit pilot: the days declared "Nothing today" reach
// computeRunwayState (so today reads declaredNoSpendToday, not unlogged), a later declaration (or its
// Undo) re-reads just those days without a full reload, and with the flag off nothing is read or
// subscribed and the state is what it always was.

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useRunway } from '../hooks/useRunway';
import { localDayNumber } from '../utils/calendarDays';

jest.mock('../lib/supabase', () => ({
    supabase: {
        from: () => {
            const chain: any = {};
            for (const m of ['select', 'eq', 'gte', 'order']) chain[m] = () => chain;
            chain.then = (r: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(r);
            return chain;
        },
    },
}));
jest.mock('../lib/withDeadline', () => ({ withDeadline: (p: Promise<unknown>) => p }));
jest.mock('../lib/analytics', () => ({ Analytics: { runwayCompleted: jest.fn() } }));
jest.mock('../lib/billScheduleStore', () => ({ fetchBillSchedule: jest.fn(async () => ({})) }));
jest.mock('../lib/billReserves', () => ({ reserveBills: () => ({ reserved: 0, paidToday: 0 }) }));
const mockRunwayRow = { current: null as Record<string, unknown> | null };
jest.mock('../lib/runwayStore', () => ({
    fetchActiveRunway: jest.fn(async () => mockRunwayRow.current),
    addRunwayTopup: jest.fn(),
    closeRunway: jest.fn(),
    createRunway: jest.fn(),
    getDeclinedTopupIds: jest.fn(async () => new Set()),
    markTopupDeclined: jest.fn(),
    resolveExpiredRunway: jest.fn(),
    updateRunwayEndDate: jest.fn(),
}));
const mockCatchUp = {
    enabled: true,
    declared: undefined as ReadonlySet<number> | undefined,
    listener: null as null | (() => void),
};
const mockLoadDeclared = jest.fn(async (..._a: unknown[]) => (mockCatchUp.enabled ? mockCatchUp.declared : undefined));
const mockSubscribe = jest.fn((_userId: unknown, listener: () => void) => { mockCatchUp.listener = listener; return () => { mockCatchUp.listener = null; }; });
jest.mock('../lib/catchUp', () => ({
    catchUpEnabled: () => mockCatchUp.enabled,
    dayKeyOf: (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    loadDeclaredNoSpendDayNumbers: (...a: unknown[]) => mockLoadDeclared(...a),
    subscribeCheckInChanges: (u: unknown, l: () => void) => mockSubscribe(u, l),
}));

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

beforeEach(() => {
    jest.clearAllMocks();
    mockCatchUp.enabled = true;
    mockCatchUp.declared = undefined;
    mockCatchUp.listener = null;
    const today = new Date();
    mockRunwayRow.current = {
        id: 'r1', starting_amount: 300, currency: 'GBP', status: 'active',
        start_date: key(addDays(today, -5)), end_date: key(addDays(today, 24)), topups: [],
    };
});

const todayNum = () => localDayNumber(new Date());

describe('useRunway with declared no-spend days', () => {
    it('passes the declared set to the calculation: a declared today is not an unlogged day', async () => {
        mockCatchUp.declared = new Set([todayNum()]);
        const { result } = renderHook(() => useRunway('u1', 'GBP'));
        await waitFor(() => expect(result.current.state).not.toBeNull());
        expect(result.current.state?.declaredNoSpendToday).toBe(true);
        expect(result.current.state?.hasLoggedToday).toBe(false);
        // Read for the window that starts at the runway's start date.
        expect(mockLoadDeclared).toHaveBeenCalledWith('u1', key(addDays(new Date(), -5)), expect.any(Date));
    });

    it('with nothing declared today stays undeclared (the existing unlogged-day reading)', async () => {
        const { result } = renderHook(() => useRunway('u1', 'GBP'));
        await waitFor(() => expect(result.current.state).not.toBeNull());
        expect(result.current.state?.declaredNoSpendToday).toBe(false);
    });

    it('re-reads just the declared days when a check-in changes, then updates the state', async () => {
        const { result } = renderHook(() => useRunway('u1', 'GBP'));
        await waitFor(() => expect(result.current.state).not.toBeNull());
        expect(result.current.state?.declaredNoSpendToday).toBe(false);
        await waitFor(() => expect(mockCatchUp.listener).not.toBeNull());
        mockCatchUp.declared = new Set([todayNum()]);
        await act(async () => { mockCatchUp.listener?.(); await Promise.resolve(); });
        await waitFor(() => expect(result.current.state?.declaredNoSpendToday).toBe(true));
        // Undo: the day goes back to unlogged.
        mockCatchUp.declared = undefined;
        await act(async () => { mockCatchUp.listener?.(); await Promise.resolve(); });
        await waitFor(() => expect(result.current.state?.declaredNoSpendToday).toBe(false));
    });

    it('flag off: nothing declared, nothing subscribed, the state is the baseline', async () => {
        mockCatchUp.enabled = false;
        mockCatchUp.declared = new Set([todayNum()]);
        const { result } = renderHook(() => useRunway('u1', 'GBP'));
        await waitFor(() => expect(result.current.state).not.toBeNull());
        expect(result.current.state?.declaredNoSpendToday).toBe(false);
        expect(mockSubscribe).not.toHaveBeenCalled();
    });
});
