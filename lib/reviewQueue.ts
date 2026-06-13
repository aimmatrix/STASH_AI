import { isInternalTransfer } from './transactionFilters';
import { supabase } from './supabase';

/** Legacy filter kept for merchant-cluster suggestions in transaction rules. */
export const REVIEW_QUEUE_CATEGORY_OR = 'category.is.null,category.eq.Other';

/** PostgREST or-filter: include uncategorised rows and real spend, skip pot/goal moves. */
export const REVIEW_QUEUE_VISIBLE_OR =
    'category.is.null,category.not.in.("Manual Stash","Goal")';

export function needsReviewQueueAttention(tx: {
    is_verified?: boolean | null;
    category?: string | null;
}): boolean {
    if (tx.is_verified) return false;
    return !isInternalTransfer(tx.category ?? null);
}

export async function fetchReviewQueueCount(userId: string): Promise<number> {
    const { count, error } = await supabase
        .from('transactions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('is_verified', false)
        .or(REVIEW_QUEUE_VISIBLE_OR);

    if (error) {
        console.warn('[reviewQueue] count fetch failed', error);
        return 0;
    }
    return count ?? 0;
}

export async function fetchReviewQueueTransactions(userId: string, limit = 50) {
    return supabase
        .from('transactions')
        .select('*')
        .eq('user_id', userId)
        .eq('is_verified', false)
        .or(REVIEW_QUEUE_VISIBLE_OR)
        .order('created_at', { ascending: false })
        .limit(limit);
}

export async function bulkApproveReviewQueueTransactions(
    userId: string,
    transactionIds: string[],
): Promise<{ ok: boolean }> {
    if (transactionIds.length === 0) return { ok: true };

    const { error } = await supabase
        .from('transactions')
        .update({ is_verified: true })
        .eq('user_id', userId)
        .in('id', transactionIds);

    if (error) {
        console.warn('[reviewQueue] bulk approve failed', error);
        return { ok: false };
    }
    return { ok: true };
}

export async function bulkIgnoreReviewQueueTransactions(
    userId: string,
    transactions: { id: string; category?: string | null }[],
): Promise<{ ok: boolean }> {
    if (transactions.length === 0) return { ok: true };

    const uncategorizedIds = transactions
        .filter((tx) => !tx.category?.trim())
        .map((tx) => tx.id);
    const categorizedIds = transactions
        .filter((tx) => !!tx.category?.trim())
        .map((tx) => tx.id);

    if (uncategorizedIds.length > 0) {
        const { error } = await supabase
            .from('transactions')
            .update({ is_verified: true, category: 'Other' })
            .eq('user_id', userId)
            .in('id', uncategorizedIds);
        if (error) {
            console.warn('[reviewQueue] bulk ignore (uncategorized) failed', error);
            return { ok: false };
        }
    }

    if (categorizedIds.length > 0) {
        const { error } = await supabase
            .from('transactions')
            .update({ is_verified: true })
            .eq('user_id', userId)
            .in('id', categorizedIds);
        if (error) {
            console.warn('[reviewQueue] bulk ignore (categorized) failed', error);
            return { ok: false };
        }
    }

    return { ok: true };
}
