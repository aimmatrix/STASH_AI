// lib/roastMode.ts
//
// "Roast Me" — the shareable moment where Atlas takes the piss out of the
// user's spending. The roast itself is FREE; it just needs something to roast.
//
// This module owns the ONE rule that decides whether a roast is worth running:
// is there enough real spend in the trailing window to be specific about? A
// roast built on three transactions is generic filler ("you like coffee") and
// burns the joke, so below the threshold we redirect the user to the statement
// scanner (app/scan-expenses — Pro-gated by its own <ProGate featureKey="scanReceipts">;
// nothing new is gated here) and invite them back afterwards.
//
// Counting reuses the SAME definitions as the rest of the app: the trailing
// calendar-month window from lib/categorySpendingHistory (so "3 months" means
// exactly what Atlas's spending_history context block means) and the shared
// isCountableSpend filter (so internal pot/goal transfers and manual
// adjustments never inflate the count).

import { categoryWindowStart } from './categorySpendingHistory';
import { supabase } from './supabase';
import { isCountableSpend } from './transactionFilters';

/** Trailing window the roast reasons over — matches Atlas's spending_history. */
export const ROAST_WINDOW_MONTHS = 3;

/**
 * Minimum countable spend transactions in the window before a roast can be
 * personal rather than generic. ~15 over 3 months is roughly "logged something
 * most weeks" — enough for at least two categories with repeat merchants.
 */
export const ROAST_MIN_TRANSACTIONS = 15;

export interface RoastDataCheck {
    /** Countable spend rows found in the window. */
    transactions: number;
    /** True when there's enough to roast; false → send them to the scanner. */
    enough: boolean;
}

/**
 * Count the user's countable spend transactions over the trailing window.
 *
 * Fail-SOFT in the direction of running the roast: a query error returns
 * `enough: true` with a -1 count, because silently telling a user with real
 * data to "go scan your statements" is a much worse failure than a slightly
 * thin roast. The count is never persisted or sent to the server.
 */
export async function checkRoastData(
    userId: string,
    now: Date = new Date(),
    months: number = ROAST_WINDOW_MONTHS,
): Promise<RoastDataCheck> {
    try {
        const windowStart = categoryWindowStart(now, months).toISOString();
        const { data, error } = await supabase
            .from('transactions')
            // bank_account_id/merchant/description are what isCountableSpend
            // reads to spot a linked credit-card repayment — omitting them made
            // every repayment count as spend.
            .select('amount, category, bank_account_id, merchant, description')
            .eq('user_id', userId)
            .lt('amount', 0)
            .gte('created_at', windowStart)
            .limit(500);

        if (error || !data) return { transactions: -1, enough: true };

        let count = 0;
        for (const row of data) {
            if (isCountableSpend({
                amount: row.amount,
                category: row.category,
                bank_account_id: row.bank_account_id,
                merchant: row.merchant,
                description: row.description,
            })) count += 1;
            if (count >= ROAST_MIN_TRANSACTIONS) break; // early out — we only need the verdict
        }
        return { transactions: count, enough: count >= ROAST_MIN_TRANSACTIONS };
    } catch {
        return { transactions: -1, enough: true };
    }
}
