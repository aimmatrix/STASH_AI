import { supabase } from './supabase';
import { parseSharedGoalWithdrawals, type SharedGoalWithdrawal } from './sharedGoalWithdraw';

/**
 * Withdrawals on a shared goal, visible to every member (see migration
 * 20261007130000_get_shared_goal_withdrawals.sql).
 *
 * Never throws and never blocks the screen it feeds: if the RPC is missing (app
 * ahead of the migration), the network drops, or the caller is not a member, the
 * goal and chat simply render without withdrawal rows, exactly as before.
 */
export async function fetchSharedGoalWithdrawals(goalId: string): Promise<SharedGoalWithdrawal[]> {
    try {
        const { data, error } = await supabase.rpc('get_shared_goal_withdrawals', {
            p_goal_id: goalId,
        });
        if (error) return [];
        return parseSharedGoalWithdrawals(data);
    } catch {
        return [];
    }
}
