import { supabase } from './supabase';
import { fetchPlannedCashflows } from './plannedCashflowStore';
import type { BillSchedule } from './billReserves';

export async function fetchBillSchedule(userId: string): Promise<BillSchedule> {
    const [subs, obligations, planned] = await Promise.all([
        supabase.from('subscriptions').select('merchant, amount, cycle, billing_day, next_billing_date, is_active, is_sample, currency_code, is_bnpl, bnpl_installment_count, bnpl_installments_paid').eq('user_id', userId).eq('is_active', true),
        supabase.from('obligations').select('name, total_amount, currency_code, frequency, next_due_date, is_active').eq('user_id', userId).eq('is_active', true),
        fetchPlannedCashflows(userId),
    ]);
    if (subs.error) throw subs.error;
    if (obligations.error) throw obligations.error;
    return { subscriptions: subs.data ?? [], obligations: obligations.data ?? [], planned };
}
