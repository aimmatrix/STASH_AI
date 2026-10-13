/**
 * hooks/useSharedGoalPlan — account switches reset state, a failed refresh
 * keeps the last good plan but says so, goal changes recompute, and writes
 * only ever target the viewer's own commitment.
 */
jest.mock('expo-calendar', () => ({ requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn() }));
const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
const mockFetchGoalPlan = jest.fn(async () => ({ status: 'ok', plan: null }));
const mockClear = jest.fn(async () => ({ ok: true }));
jest.mock('../lib/goalPlans', () => ({
    fetchGoalPlan: (...a: unknown[]) => mockFetchGoalPlan(...(a as [])),
    clearGoalPlan: (...a: unknown[]) => mockClear(...(a as [])),
    snoozeGoalPlan: jest.fn(),
    newRequestId: () => 'req-1',
}));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { DeviceEventEmitter } from 'react-native';
import { useSharedGoalPlan } from '../hooks/useSharedGoalPlan';
import { GOALS_CHANGED_EVENT } from '../lib/goals';

const payload = (caller: string, amount = 10) => ({
    data: {
        goal: { id: 'g', user_id: 'a', target_amount: 600, current_amount: 360, target_date: null, currency_code: 'GBP' },
        members: [{ user_id: 'a', is_owner: true }, { user_id: 'b', is_owner: false }],
        commitments: [{ user_id: 'b', amount, currency_code: 'GBP', cadence: 'weekly', first_due_date: '2026-10-09', revision: 1, accepted_at: '2026-10-08T00:00:00Z' }],
        caller_id: caller,
    },
    error: null,
});

beforeEach(() => {
    mockRpc.mockReset();
    mockClear.mockClear();
});

it('loads the persisted plan and builds it', async () => {
    mockRpc.mockResolvedValue(payload('a'));
    const { result } = renderHook(() => useSharedGoalPlan('g', 'a'));
    await waitFor(() => expect(result.current.availability).toBe('ready'));
    expect(result.current.plan?.committedCount).toBe(1);
    expect(result.current.plan?.memberCount).toBe(2);
});

it('an account switch drops the previous user\'s plan before loading the next', async () => {
    mockRpc.mockResolvedValueOnce(payload('a'));
    const { result, rerender } = renderHook(({ uid }: { uid: string }) => useSharedGoalPlan('g', uid), { initialProps: { uid: 'a' } });
    await waitFor(() => expect(result.current.availability).toBe('ready'));
    let resolveNext: (v: unknown) => void = () => {};
    mockRpc.mockReturnValueOnce(new Promise((r) => { resolveNext = r; }));
    rerender({ uid: 'b' });
    expect(result.current.data).toBeNull();
    expect(result.current.availability).toBe('loading');
    await act(async () => { resolveNext(payload('b')); });
    await waitFor(() => expect(result.current.availability).toBe('ready'));
});

it('a failed refresh keeps the last good plan on screen; a first failure is an error, not empty', async () => {
    mockRpc.mockResolvedValueOnce(payload('a')).mockResolvedValueOnce({ data: null, error: { code: '08006', message: 'offline' } });
    const { result } = renderHook(() => useSharedGoalPlan('g', 'a'));
    await waitFor(() => expect(result.current.availability).toBe('ready'));
    await act(async () => { await result.current.refresh(); });
    expect(result.current.availability).toBe('ready');
    expect(result.current.stale).toBe(true);
    expect(result.current.plan?.committedCount).toBe(1);

    mockRpc.mockResolvedValue({ data: null, error: { code: '08006', message: 'offline' } });
    const fresh = renderHook(() => useSharedGoalPlan('g2', 'a'));
    await waitFor(() => expect(fresh.result.current.availability).toBe('error'));
    expect(fresh.result.current.plan).toBeNull();
});

it('a missing backend reads as unavailable', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'no fn' } });
    const { result } = renderHook(() => useSharedGoalPlan('g', 'a'));
    await waitFor(() => expect(result.current.availability).toBe('unavailable'));
});

it('recomputes when this goal changes (contribution, withdrawal, date edit, membership)', async () => {
    mockRpc.mockResolvedValueOnce(payload('a', 10)).mockResolvedValueOnce(payload('a', 20));
    const { result } = renderHook(() => useSharedGoalPlan('g', 'a'));
    await waitFor(() => expect(result.current.plan?.perCadence[0]?.minor).toBe(1000));
    await act(async () => { DeviceEventEmitter.emit(GOALS_CHANGED_EVENT, { goalId: 'g', reason: 'contribution_changed' }); });
    await waitFor(() => expect(result.current.plan?.perCadence[0]?.minor).toBe(2000));
});

it('sharing writes only the caller\'s own commitment, with the revision they reviewed', async () => {
    mockRpc.mockImplementation((fn: string) => Promise.resolve(fn === 'get_shared_goal_plan'
        ? payload('b')
        : { data: { success: true, duplicate: false, commitment: { user_id: 'b', amount: 12, currency_code: 'GBP', cadence: 'weekly', first_due_date: '2026-10-09', revision: 2, accepted_at: '2026-10-09T00:00:00Z' } }, error: null }));
    const { result } = renderHook(() => useSharedGoalPlan('g', 'b'));
    await waitFor(() => expect(result.current.availability).toBe('ready'));
    let res: unknown;
    await act(async () => { res = await result.current.share({ amount: 12, cadence: 'weekly', firstDueDate: '2026-10-09' }, 'req-9'); });
    expect(res).toMatchObject({ status: 'saved' });
    const call = mockRpc.mock.calls.find((c) => c[0] === 'save_shared_goal_commitment');
    expect(call?.[1]).toEqual({
        p_goal_id: 'g', p_amount: 12, p_cadence: 'weekly', p_first_due_date: '2026-10-09', p_expected_revision: 1, p_request_id: 'req-9',
    });
    expect(Object.keys(call?.[1] ?? {})).not.toContain('p_user_id');
});
