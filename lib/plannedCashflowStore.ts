import { supabase } from './supabase';
import { planDate, type PlannedCashflow } from './plannedCashflows';

export async function fetchPlannedCashflows(userId: string): Promise<PlannedCashflow[]> {
    const { data, error } = await supabase.from('planned_cashflows').select('*').eq('user_id', userId).order('due_date');
    // Missing schema is not an empty plan: callers must show an unavailable state.
    if (error) throw error;
    return (data ?? []).map(row => ({ ...row, status: row.status === 'recorded' && !row.transaction_id ? 'planned' : row.status, amount: row.amount == null ? null : Number(row.amount) }));
}

export async function savePlannedCashflow(userId: string, row: Omit<PlannedCashflow, 'id'> & { id?: string }): Promise<void> {
    if (!planDate(row.due_date) || !row.label.trim() || row.label.trim().length > 120 ||
        (row.amount != null && (!Number.isFinite(row.amount) || row.amount <= 0 || row.amount > 10000000)) ||
        (row.direction === 'expense' && row.amount == null)) throw new Error('Check the amount, label and date.');
    const { error } = await supabase.from('planned_cashflows').upsert({ ...row, user_id: userId, label: row.label.trim(),
        transaction_id: row.status === 'recorded' ? row.transaction_id ?? null : null },
        row.origin_key && !row.id ? { onConflict: 'user_id,origin_key' } : undefined);
    if (error) throw error;
}
