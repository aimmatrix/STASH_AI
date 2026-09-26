// lib/budgetCommitments.ts
//
// Loads what the user has already signed up for each month (tracked
// subscriptions, live BNPL plans) so a suggested budget never plans less than
// the bills already on their way. The pure part is committedMonthlyByCategory
// in lib/spendingAudit.ts.

import { committedMonthlyByCategory } from './spendingAudit';
import { supabase } from './supabase';

/** Throws on a failed load: a budget built without its floors could cut real bills. */
export async function loadCommittedMonthly(userId: string, homeCurrency: string): Promise<Record<string, number>> {
    const { data, error } = await supabase
        .from('subscriptions')
        .select('amount, cycle, currency_code, category, is_active, is_sample, is_bnpl, bnpl_installment_count, bnpl_installments_paid')
        .eq('user_id', userId);
    if (error) throw error;
    return committedMonthlyByCategory(data ?? [], homeCurrency);
}
