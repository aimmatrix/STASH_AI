/**
 * The coach's contribution path records money ONCE: one atomic RPC keyed by a
 * request id, no separate client wallet debit or audit insert, and the legacy
 * three-call path only when the RPC is not deployed yet.
 */
import { act, renderHook } from '@testing-library/react-native';

const mockRpc = jest.fn();
const mockInsert = jest.fn();
let mockProfileCurrency: string | null = 'GBP';
jest.mock('../lib/supabase', () => {
    const single = (table: string) => ({
        select: () => ({
            eq: () => ({
                maybeSingle: async () => ({ data: table === 'goals' ? { currency_code: 'GBP' } : { currency_code: mockProfileCurrency }, error: null }),
            }),
        }),
        insert: (row: unknown) => mockInsert(table, row),
    });
    return {
        supabase: {
            auth: {
                getUser: async () => ({ data: { user: { id: 'user-1' } } }),
                getSession: async () => ({ data: { session: { user: { id: 'user-1' } } } }),
            },
            from: (table: string) => single(table),
            rpc: (...args: unknown[]) => mockRpc(...args),
            channel: () => ({ on: function () { return this; }, subscribe: () => ({}) }),
            removeChannel: () => undefined,
        },
    };
});
jest.mock('../lib/analytics', () => ({ Analytics: { goalSavingsAdded: jest.fn(), goalWithdrawn: jest.fn() } }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../lib/offlineQueue', () => ({ enqueueOfflineTransaction: jest.fn() }));

import { useGoalWithdrawals } from '../hooks/useGoalWithdrawals';
import { Analytics } from '../lib/analytics';

beforeEach(() => {
    mockProfileCurrency = 'GBP';
    mockRpc.mockReset();
    mockInsert.mockReset();
    (Analytics.goalSavingsAdded as jest.Mock).mockReset();
});

describe('saveToGoal with a request id', () => {
    it('uses the atomic RPC once and never debits the wallet or writes the audit row from the client', async () => {
        mockRpc.mockResolvedValueOnce({ data: { success: true, duplicate: false, contribution_id: 'c1', recorded_amount: 15, new_total: 135 }, error: null });
        const { result } = renderHook(() => useGoalWithdrawals(null));
        let res: Awaited<ReturnType<typeof result.current.saveToGoal>> | undefined;
        await act(async () => {
            res = await result.current.saveToGoal('goal-1', 15, { name: 'Trip' }, { requestId: 'req-1' });
        });
        expect(mockRpc).toHaveBeenCalledTimes(1);
        expect(mockRpc).toHaveBeenCalledWith('record_personal_goal_saving', {
            p_goal_id: 'goal-1',
            p_goal_amount: 15,
            p_source_amount: 15,
            p_source_currency: 'GBP',
            p_exchange_rate: 1,
            p_request_id: 'req-1',
        });
        expect(mockInsert).not.toHaveBeenCalled();
        expect(res).toMatchObject({ success: true, recorded_amount: 15, new_total: 135, duplicate: false, contribution_id: 'c1' });
        expect(Analytics.goalSavingsAdded).toHaveBeenCalledTimes(1);
    });

    it('a profile with no currency uses the legacy path, never the RPC that would refuse it', async () => {
        // record_personal_goal_saving falls back to GBP; the client to the goal's
        // currency. Sending it would be a currency_mismatch on every attempt.
        mockProfileCurrency = null;
        mockInsert.mockResolvedValue({ error: null });
        mockRpc.mockResolvedValue({ data: { success: true, new_total: 135, contribution_id: 'c1' }, error: null });
        const { result } = renderHook(() => useGoalWithdrawals(null));
        await act(async () => {
            await result.current.saveToGoal('goal-1', 15, { name: 'Trip' }, { requestId: 'req-1' });
        });
        expect(mockRpc.mock.calls[0][0]).toBe('add_personal_goal_savings');
        expect(mockRpc.mock.calls.some((c) => c[0] === 'record_personal_goal_saving')).toBe(false);
    });

    it('a replayed request is a success that records nothing new (and is not counted twice)', async () => {
        mockRpc.mockResolvedValueOnce({ data: { success: true, duplicate: true, contribution_id: 'c1', recorded_amount: 15, new_total: 135 }, error: null });
        const { result } = renderHook(() => useGoalWithdrawals(null));
        let res: Awaited<ReturnType<typeof result.current.saveToGoal>> | undefined;
        await act(async () => {
            res = await result.current.saveToGoal('goal-1', 15, { name: 'Trip' }, { requestId: 'req-1' });
        });
        expect(res).toMatchObject({ success: true, duplicate: true });
        expect(Analytics.goalSavingsAdded).not.toHaveBeenCalled();
        expect(mockInsert).not.toHaveBeenCalled();
    });

    it('a failed save reports failure without celebrating', async () => {
        mockRpc.mockResolvedValueOnce({ data: { error: 'goal_archived', message: 'This goal is archived.' }, error: null });
        const { result } = renderHook(() => useGoalWithdrawals(null));
        let res: Awaited<ReturnType<typeof result.current.saveToGoal>> | undefined;
        await act(async () => {
            res = await result.current.saveToGoal('goal-1', 15, { name: 'Trip' }, { requestId: 'req-2' });
        });
        expect(res).toMatchObject({ success: false, error: 'goal_archived' });
        expect(Analytics.goalSavingsAdded).not.toHaveBeenCalled();
    });

    it('falls back to the legacy calls only when the RPC is not deployed', async () => {
        mockRpc
            .mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'not found' } })
            .mockResolvedValueOnce({ data: { success: true, new_total: 135, contribution_id: 'c9' }, error: null })
            .mockResolvedValueOnce({ data: 100, error: null });
        mockInsert.mockResolvedValue({ error: null });
        const { result } = renderHook(() => useGoalWithdrawals(null));
        await act(async () => {
            await result.current.saveToGoal('goal-1', 15, { name: 'Trip' }, { requestId: 'req-3' });
        });
        expect(mockRpc.mock.calls.map((c) => c[0])).toEqual(['record_personal_goal_saving', 'add_personal_goal_savings', 'adjust_wallet_balance']);
        expect(mockInsert).toHaveBeenCalledTimes(1);
    });
});
