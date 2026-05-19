/**
 * __tests__/useSubGoals.test.ts
 *
 * Coverage for useSubGoals:
 *   - Initial mount with valid parentGoalId calls get_sub_goal_progress and exposes rows.
 *   - create() calls create_sub_goal RPC and triggers refetch + emitGoalsChanged.
 *   - remove() calls delete_sub_goal RPC and triggers refetch.
 *   - pro_required error from create surfaces as thrown Error('pro_required').
 *   - null/undefined parentGoalId results in no RPC call and empty subGoals.
 */

jest.mock('../lib/supabase', () => {
    const channelMock = {
        on: jest.fn().mockReturnThis(),
        subscribe: jest.fn().mockReturnThis(),
    };
    return {
        supabase: {
            rpc: jest.fn(),
            channel: jest.fn(() => channelMock),
            removeChannel: jest.fn(),
        },
    };
});

jest.mock('../lib/goals', () => ({
    emitGoalsChanged: jest.fn(),
}));

import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useSubGoals } from '../hooks/useSubGoals';
import { supabase } from '../lib/supabase';
import { emitGoalsChanged } from '../lib/goals';

const rpcMock = supabase.rpc as jest.Mock;
const emitMock = emitGoalsChanged as jest.Mock;

beforeEach(() => {
    rpcMock.mockReset();
    emitMock.mockReset();
});

describe('useSubGoals', () => {
    it('does not call RPC when parentGoalId is null', async () => {
        const { result } = renderHook(() => useSubGoals(null));
        await act(async () => {});

        expect(rpcMock).not.toHaveBeenCalled();
        expect(result.current.subGoals).toEqual([]);
        expect(result.current.loading).toBe(false);
    });

    it('does not call RPC when parentGoalId is undefined', async () => {
        const { result } = renderHook(() => useSubGoals(undefined));
        await act(async () => {});

        expect(rpcMock).not.toHaveBeenCalled();
        expect(result.current.subGoals).toEqual([]);
    });

    it('calls get_sub_goal_progress on mount with valid parentGoalId', async () => {
        const rows = [
            { sub_goal_id: 'sg-1', name: 'Activities', target_amount: 200, current_amount: 50 },
        ];
        rpcMock.mockResolvedValueOnce({ data: rows, error: null });

        const { result } = renderHook(() => useSubGoals('parent-1'));

        await waitFor(() => expect(result.current.loading).toBe(false));

        expect(rpcMock).toHaveBeenCalledWith('get_sub_goal_progress', {
            p_parent_goal_id: 'parent-1',
        });
        expect(result.current.subGoals).toEqual(rows);
        expect(result.current.error).toBeNull();
    });

    it('create() calls create_sub_goal RPC and triggers refetch + emitGoalsChanged', async () => {
        // Initial fetch
        rpcMock.mockResolvedValueOnce({ data: [], error: null });
        // create_sub_goal returns new id
        rpcMock.mockResolvedValueOnce({ data: 'new-sub-id', error: null });
        // refetch after create
        rpcMock.mockResolvedValueOnce({
            data: [
                {
                    sub_goal_id: 'new-sub-id',
                    name: 'Activities',
                    target_amount: 200,
                    current_amount: 0,
                },
            ],
            error: null,
        });

        const { result } = renderHook(() => useSubGoals('parent-1'));
        await waitFor(() => expect(result.current.loading).toBe(false));

        let returnedId: string | undefined;
        await act(async () => {
            returnedId = await result.current.create('Activities', 200);
        });

        expect(returnedId).toBe('new-sub-id');
        expect(rpcMock).toHaveBeenCalledWith('create_sub_goal', {
            p_parent_goal_id: 'parent-1',
            p_name: 'Activities',
            p_target_amount: 200,
        });
        // 3 calls: initial fetch, create_sub_goal, refetch
        expect(rpcMock).toHaveBeenCalledTimes(3);
        expect(emitMock).toHaveBeenCalledWith({
            reason: 'sub_goal_changed',
            goalId: 'parent-1',
        });
    });

    it('remove() calls delete_sub_goal RPC and triggers refetch', async () => {
        rpcMock.mockResolvedValueOnce({ data: [], error: null }); // initial
        rpcMock.mockResolvedValueOnce({ data: null, error: null }); // delete
        rpcMock.mockResolvedValueOnce({ data: [], error: null }); // refetch

        const { result } = renderHook(() => useSubGoals('parent-1'));
        await waitFor(() => expect(result.current.loading).toBe(false));

        await act(async () => {
            await result.current.remove('sg-1');
        });

        expect(rpcMock).toHaveBeenCalledWith('delete_sub_goal', {
            p_sub_goal_id: 'sg-1',
        });
        expect(rpcMock).toHaveBeenCalledTimes(3);
        expect(emitMock).toHaveBeenCalledWith({
            reason: 'sub_goal_changed',
            goalId: 'parent-1',
        });
    });

    it('throws Error("pro_required") when create_sub_goal returns pro_required', async () => {
        rpcMock.mockResolvedValueOnce({ data: [], error: null }); // initial
        rpcMock.mockResolvedValueOnce({
            data: null,
            error: { message: 'pro_required' },
        });

        const { result } = renderHook(() => useSubGoals('parent-1'));
        await waitFor(() => expect(result.current.loading).toBe(false));

        await expect(
            act(async () => {
                await result.current.create('Activities', 200);
            }),
        ).rejects.toThrow('pro_required');
    });
});
