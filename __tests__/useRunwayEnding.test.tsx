/**
 * hooks/useRunway: what happens when a stretch has ended.
 *  - It is closed with the HONEST result: made_it / ran_out only with complete
 *    evidence, otherwise outcome NULL (runways.outcome cannot hold 'unknown').
 *    Evidence is complete when fully logged OR a balance check-in exists.
 *  - A runway the server closed while the user was away still gets its
 *    "Your stretch ended" moment once, and dismissing it records "summary seen".
 *  - "Check my balance" defers (does NOT mark seen); the next saved check-in
 *    re-evaluates and shows the resolved finale once.
 *  - The ended-runway lookup never blocks `loading` and runs once per session.
 */
import { DeviceEventEmitter } from 'react-native';
import { renderHook, waitFor, act } from '@testing-library/react-native';
import { __resetRunwayEndedSessionForTests, useRunway } from '../hooks/useRunway';
import type { RunwayRecord, RunwayTxn } from '../lib/runway';

const mockFetchActive = jest.fn();
const mockResolveExpired = jest.fn();
const mockFetchUnseenEnded = jest.fn();
const mockMarkSeen = jest.fn();
const mockRecordOutcome = jest.fn();
const mockLastCheckIn = jest.fn();
let mockTxns: RunwayTxn[] = [];

jest.mock('../lib/runwayStore', () => ({
    fetchActiveRunway: (...a: unknown[]) => mockFetchActive(...a),
    resolveExpiredRunway: (...a: unknown[]) => mockResolveExpired(...a),
    fetchUnseenEndedRunway: (...a: unknown[]) => mockFetchUnseenEnded(...a),
    markFinaleSeen: (...a: unknown[]) => mockMarkSeen(...a),
    recordEndedOutcome: (...a: unknown[]) => mockRecordOutcome(...a),
    addRunwayTopup: jest.fn(), closeRunway: jest.fn(), createRunway: jest.fn(),
    getDeclinedTopupIds: jest.fn(() => Promise.resolve(new Set())),
    markTopupDeclined: jest.fn(), updateRunwayEndDate: jest.fn(),
}));
jest.mock('../lib/balanceCheckIn', () => ({
    CHECK_IN_MERCHANT: 'Balance check-in',
    fetchLastCheckInAt: (...a: unknown[]) => mockLastCheckIn(...a),
}));
jest.mock('../lib/billScheduleStore', () => ({
    fetchBillSchedule: jest.fn(() => Promise.resolve({ subscriptions: [], obligations: [], planned: [] })),
}));
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: () => {
            const chain: Record<string, unknown> = {};
            chain.select = () => chain;
            chain.eq = () => chain;
            chain.gte = () => chain;
            chain.order = () => Promise.resolve({ data: mockTxns, error: null });
            return chain;
        },
    },
}));
jest.mock('../lib/withDeadline', () => ({ withDeadline: (p: Promise<unknown>) => p }));
jest.mock('../lib/analytics', () => ({
    Analytics: { runwayCompleted: jest.fn(), runwayTopup: jest.fn(), runwayAbandoned: jest.fn() },
}));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));

// Ended three days ago (relative to the real clock, so isExpired is true).
const day = (offset: number) => {
    const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + offset);
    return d;
};
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function runwayFor(id: string, status: RunwayRecord['status'] = 'active'): RunwayRecord {
    return {
        id, user_id: 'u-1', starting_amount: 100, currency: 'GBP',
        start_date: iso(day(-7)), end_date: iso(day(-3)), status, outcome: null, topups: [],
    };
}
const loggedEveryDay = (): RunwayTxn[] =>
    [-7, -6, -5, -4, -3].map(o => ({ id: `t${o}`, amount: -10, category: 'Food', created_at: day(o).toISOString() }));

beforeEach(() => {
    jest.clearAllMocks();
    __resetRunwayEndedSessionForTests();
    mockTxns = [];
    mockFetchUnseenEnded.mockResolvedValue(null);
    mockLastCheckIn.mockResolvedValue(null);
    mockResolveExpired.mockImplementation((_rw: RunwayRecord, result: string) => Promise.resolve(result));
    jest.spyOn(console, 'warn').mockImplementation(() => { });
});

describe('closing an ended runway on open', () => {
    it('with nothing logged and no check-in it closes as UNKNOWN (stored as NULL), never made_it', async () => {
        mockFetchActive.mockResolvedValue(runwayFor('rw-quiet'));
        const { result } = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(result.current.finale).not.toBeNull());
        expect(mockResolveExpired).toHaveBeenCalledWith(expect.objectContaining({ id: 'rw-quiet' }), 'unknown');
        expect(result.current.finale?.outcome).toBe('unknown');
        expect(result.current.finale?.leak).toBeNull();
        expect(result.current.finale?.leftOver).toBe(0);
    });

    it('fully logged closes as made_it with NO check-in', async () => {
        mockTxns = loggedEveryDay();
        mockFetchActive.mockResolvedValue(runwayFor('rw-full'));
        const { result } = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(result.current.finale).not.toBeNull());
        expect(mockResolveExpired).toHaveBeenCalledWith(expect.objectContaining({ id: 'rw-full' }), 'made_it');
        expect(result.current.finale?.outcome).toBe('made_it');
        expect(result.current.finale?.leftOver).toBe(50);
    });

    it('unlogged days + a check-in closes as made_it, and the check-in drop comes off the left-over', async () => {
        mockTxns = [
            { id: 't-7', amount: -10, category: 'Food', created_at: day(-7).toISOString() },
            { id: 'ci', amount: -30, category: 'Adjustment', type: 'transfer', merchant: 'Balance check-in', created_at: day(-1).toISOString() },
        ];
        mockLastCheckIn.mockResolvedValue(day(-1).toISOString());
        mockFetchActive.mockResolvedValue(runwayFor('rw-ci'));
        const { result } = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(result.current.finale).not.toBeNull());
        expect(result.current.finale?.outcome).toBe('made_it');
        expect(result.current.finale?.leftOver).toBe(60); // 100 - 10 logged - 30 check-in drop
    });

    it('unlogged days and no check-in is unknown', async () => {
        mockTxns = [{ id: 't-7', amount: -10, category: 'Food', created_at: day(-7).toISOString() }];
        mockFetchActive.mockResolvedValue(runwayFor('rw-nocheck'));
        const { result } = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(result.current.finale).not.toBeNull());
        expect(mockResolveExpired).toHaveBeenCalledWith(expect.objectContaining({ id: 'rw-nocheck' }), 'unknown');
    });
});

describe('a runway the server closed while the user was away', () => {
    it('shows "your stretch ended" once, and dismissing records summary seen', async () => {
        mockFetchActive.mockResolvedValue(null);
        mockFetchUnseenEnded.mockResolvedValue(runwayFor('rw-server', 'completed'));
        const { result } = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(result.current.finale).not.toBeNull());
        expect(result.current.finale?.outcome).toBe('unknown');
        expect(mockRecordOutcome).not.toHaveBeenCalled(); // no complete evidence: nothing is recorded

        act(() => result.current.dismissFinale());
        expect(result.current.finale).toBeNull();
        expect(mockMarkSeen).toHaveBeenCalledWith('u-1', 'rw-server');
    });

    it('records the outcome only when the client has complete evidence (fills a NULL)', async () => {
        mockTxns = loggedEveryDay();
        mockFetchActive.mockResolvedValue(null);
        mockFetchUnseenEnded.mockResolvedValue(runwayFor('rw-server-full', 'completed'));
        const { result } = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(result.current.finale).not.toBeNull());
        expect(result.current.finale?.outcome).toBe('made_it');
        // Not before it is seen: the lookup finds rows by their NULL outcome, so an early write could lose the finale.
        expect(mockRecordOutcome).not.toHaveBeenCalled();
        act(() => result.current.dismissFinale());
        expect(mockRecordOutcome).toHaveBeenCalledWith('rw-server-full', 'made_it');
    });

    it('a failing lookup never turns the empty state into an error', async () => {
        mockFetchActive.mockResolvedValue(null);
        mockFetchUnseenEnded.mockRejectedValue(new Error('offline'));
        const { result } = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.error).toBeNull();
        expect(result.current.finale).toBeNull();
    });
});

describe('the ended-runway lookup does not slow anyone', () => {
    it('never holds up `loading` (Home waits on it), even if the lookup never settles', async () => {
        mockFetchActive.mockResolvedValue(null);
        mockFetchUnseenEnded.mockReturnValue(new Promise(() => { /* never settles */ }));
        const { result } = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(mockFetchUnseenEnded).toHaveBeenCalledTimes(1);
        expect(result.current.finale).toBeNull();
    });

    it('runs at most once per session per user, however often the card refreshes', async () => {
        mockFetchActive.mockResolvedValue(null);
        const { result } = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(result.current.loading).toBe(false));
        await act(async () => { await result.current.refresh(); });
        await act(async () => { await result.current.refresh(); });
        expect(mockFetchUnseenEnded).toHaveBeenCalledTimes(1);
    });

    it('a different user gets their own single lookup', async () => {
        mockFetchActive.mockResolvedValue(null);
        const a = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(a.result.current.loading).toBe(false));
        const b = renderHook(() => useRunway('u-2', 'GBP'));
        await waitFor(() => expect(b.result.current.loading).toBe(false));
        expect(mockFetchUnseenEnded).toHaveBeenCalledTimes(2);
    });

    it('does not look at all for a user who has an active runway', async () => {
        mockFetchActive.mockResolvedValue({ ...runwayFor('rw-live'), end_date: iso(day(5)) });
        const { result } = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(mockFetchUnseenEnded).not.toHaveBeenCalled();
    });
});

describe('"Check my balance" does not mark the summary as seen', () => {
    const emitCheckIn = () => act(() => { DeviceEventEmitter.emit('dashboard:invalidate', { reason: 'balance-checkin' }); });

    async function showUnknownFinale(id: string) {
        mockFetchActive.mockResolvedValue(null);
        mockFetchUnseenEnded.mockResolvedValue(runwayFor(id, 'completed'));
        mockTxns = [{ id: 't-7', amount: -10, category: 'Food', created_at: day(-7).toISOString() }];
        const hook = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(hook.result.current.finale).not.toBeNull());
        expect(hook.result.current.finale?.outcome).toBe('unknown');
        return hook;
    }

    it('deferring closes the moment without recording it as seen', async () => {
        const { result } = await showUnknownFinale('rw-defer');
        act(() => result.current.deferFinale());
        expect(result.current.finale).toBeNull();
        expect(mockMarkSeen).not.toHaveBeenCalled();
    });

    it('after the check-in lands it shows the RESOLVED finale once and fills the NULL outcome', async () => {
        const { result } = await showUnknownFinale('rw-resolve');
        act(() => result.current.deferFinale());
        mockLastCheckIn.mockResolvedValue(day(0).toISOString()); // the check-in the person just made
        emitCheckIn();
        await waitFor(() => expect(result.current.finale).not.toBeNull());
        expect(result.current.finale?.outcome).toBe('made_it');
        expect(mockRecordOutcome).not.toHaveBeenCalled();

        // Shown once: dismissing records it as seen, and a second check-in event does nothing.
        act(() => result.current.dismissFinale());
        expect(mockMarkSeen).toHaveBeenCalledWith('u-1', 'rw-resolve');
        expect(mockRecordOutcome).toHaveBeenCalledWith('rw-resolve', 'made_it');
        emitCheckIn();
        await act(async () => { await Promise.resolve(); });
        expect(result.current.finale).toBeNull();
    });

    it('a check-in that still settles nothing is marked seen quietly (no second "check your balance")', async () => {
        const { result } = await showUnknownFinale('rw-still');
        act(() => result.current.deferFinale());
        mockLastCheckIn.mockResolvedValue(null); // the sheet saved nothing we can see
        emitCheckIn();
        await waitFor(() => expect(mockMarkSeen).toHaveBeenCalledWith('u-1', 'rw-still'));
        expect(result.current.finale).toBeNull();
        expect(mockRecordOutcome).not.toHaveBeenCalled();
    });

    it('a runway closed on open (lazy path) is not shown a second time by the next refresh while deferred', async () => {
        mockTxns = [{ id: 't-7', amount: -10, category: 'Food', created_at: day(-7).toISOString() }];
        mockFetchActive.mockResolvedValueOnce(runwayFor('rw-lazy'));
        const { result } = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(result.current.finale?.runway.id).toBe('rw-lazy'));
        act(() => result.current.deferFinale());

        // The row is now completed/NULL; the next refresh finds it as "unseen" but must not re-show it.
        mockFetchActive.mockResolvedValue(null);
        mockFetchUnseenEnded.mockResolvedValue(runwayFor('rw-lazy', 'completed'));
        await act(async () => { await result.current.refresh(); });
        await act(async () => { await Promise.resolve(); });
        expect(result.current.finale).toBeNull();
        expect(mockMarkSeen).not.toHaveBeenCalled();
    });

    it('a check-in with nothing deferred does nothing', async () => {
        mockFetchActive.mockResolvedValue(null);
        const { result } = renderHook(() => useRunway('u-1', 'GBP'));
        await waitFor(() => expect(result.current.loading).toBe(false));
        mockFetchUnseenEnded.mockClear();
        emitCheckIn();
        await act(async () => { await Promise.resolve(); });
        expect(mockFetchUnseenEnded).not.toHaveBeenCalled();
    });

    it('dismissing without checking still marks it seen, as before', async () => {
        const { result } = await showUnknownFinale('rw-dismiss');
        act(() => result.current.dismissFinale());
        expect(mockMarkSeen).toHaveBeenCalledWith('u-1', 'rw-dismiss');
    });
});
