/**
 * The coach's contribution path records money ONCE: one atomic RPC keyed by a
 * request id, no separate client wallet debit or audit insert, through the same
 * lib/goalSaving path as every other entry point.
 */
import { act, renderHook } from '@testing-library/react-native';

const mockRpc = jest.fn();
const mockInsert = jest.fn();
let mockProfileCurrency: string | null = 'GBP';
let mockBalance = 500;
jest.mock('../lib/supabase', () => {
    const single = (table: string) => ({
        select: () => ({
            eq: () => ({
                maybeSingle: async () => ({
                    data: table === 'goals'
                        ? { id: 'goal-1', user_id: 'user-1', name: 'Trip', emoji: '🎯', current_amount: 120, target_amount: 200, currency_code: 'GBP', is_shared: false, archived_at: null }
                        : { currency_code: mockProfileCurrency, manual_wallet_balance: mockBalance },
                    error: null,
                }),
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
jest.mock('../lib/analytics', () => ({ Analytics: { goalSavingsAdded: jest.fn(), goalWithdrawn: jest.fn(), goalSavingNotRecorded: jest.fn() } }));
jest.mock('../lib/notificationService', () => ({ scheduleGoalReachedNotification: jest.fn(async () => undefined) }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../lib/offlineQueue', () => ({ enqueueOfflineTransaction: jest.fn() }));

import { useGoalWithdrawals } from '../hooks/useGoalWithdrawals';
import { Analytics } from '../lib/analytics';

beforeEach(() => {
    mockProfileCurrency = 'GBP';
    mockBalance = 500;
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

    it('refuses more than the Stash balance, the same as every other entry point, and writes nothing', async () => {
        mockBalance = 10;
        const { result } = renderHook(() => useGoalWithdrawals(null));
        let res: Awaited<ReturnType<typeof result.current.saveToGoal>> | undefined;
        await act(async () => {
            res = await result.current.saveToGoal('goal-1', 15, { name: 'Trip' }, { requestId: 'req-3' });
        });
        expect(res).toMatchObject({ success: false, error: 'insufficient_balance' });
        expect(res?.message).toContain('Stash balance');
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('a lost answer is retried with the same id, even if the balance would now refuse it', async () => {
        mockRpc.mockRejectedValueOnce(new TypeError('Network request failed'));
        const { result } = renderHook(() => useGoalWithdrawals(null));
        let first: Awaited<ReturnType<typeof result.current.saveToGoal>> | undefined;
        await act(async () => {
            first = await result.current.saveToGoal('goal-1', 15, { name: 'Trip' }, { requestId: 'req-4' });
        });
        expect(first).toMatchObject({ success: false, error: 'uncertain' });

        mockBalance = 0; // the first write landed: the balance has already gone down
        mockRpc.mockResolvedValueOnce({ data: { success: true, duplicate: true, contribution_id: 'c1', recorded_amount: 15, new_total: 135 }, error: null });
        let second: Awaited<ReturnType<typeof result.current.saveToGoal>> | undefined;
        await act(async () => {
            second = await result.current.saveToGoal('goal-1', 15, { name: 'Trip' }, { requestId: 'req-4' });
        });
        expect(second).toMatchObject({ success: true, duplicate: true });
        expect(mockRpc).toHaveBeenCalledTimes(2);
        expect((mockRpc.mock.calls[1][1] as { p_request_id: string }).p_request_id).toBe('req-4');
    });

    it('never falls back to the unkeyed legacy calls when a request id was given', async () => {
        mockRpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'not found' } });
        const { result } = renderHook(() => useGoalWithdrawals(null));
        let res: Awaited<ReturnType<typeof result.current.saveToGoal>> | undefined;
        await act(async () => {
            res = await result.current.saveToGoal('goal-1', 15, { name: 'Trip' }, { requestId: 'req-5' });
        });
        expect(res).toMatchObject({ success: false });
        expect(mockRpc).toHaveBeenCalledTimes(1);
        expect(mockInsert).not.toHaveBeenCalled();
    });
});
