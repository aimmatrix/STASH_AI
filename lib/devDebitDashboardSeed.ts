import { supabase } from './supabase';

const SEED_DESCRIPTION = '[DEV] Debit dashboard seed';

/**
 * One-shot dev helper: inserts a single debit (negative) transaction against
 * the user's first visible TRANSACTION/SAVINGS bank_account so Recent Activity
 * proves non–credit-card rows render.
 */
export async function seedDevDebitDashboardTransaction(userId: string): Promise<void> {
    const { data: accounts } = await supabase
        .from('bank_accounts')
        .select('id')
        .eq('user_id', userId)
        .eq('is_hidden', false)
        .in('account_type', ['TRANSACTION', 'SAVINGS'])
        .limit(1);

    const bankAccountId = accounts?.[0]?.id;
    if (!bankAccountId) return;

    const { data: existing } = await supabase
        .from('transactions')
        .select('id')
        .eq('user_id', userId)
        .eq('description', SEED_DESCRIPTION)
        .limit(1);

    if (existing && existing.length > 0) return;

    await supabase.from('transactions').insert({
        user_id: userId,
        bank_account_id: bankAccountId,
        amount: -4.5,
        merchant: 'Dev Debit Café',
        description: SEED_DESCRIPTION,
        category: 'Food',
        is_one_off: true,
    });
}
