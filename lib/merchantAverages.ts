// lib/merchantAverages.ts
//
// Computes per-merchant visit/spend averages so Atlas Nearby can ground
// "where do I usually go" / repeat-merchant framing in the user's real
// history, and so the gemini-proxy contextJSON.merchant_averages block (see
// lib/gemini_v2.ts) has real numbers to work with. Pure function — no I/O —
// so it's cheaply unit-testable in isolation from the Supabase fetch.

import { isCountableSpend } from './transactionFilters';

export interface MerchantAverageInputTx {
    merchant?: string | null;
    amount: number;
    type?: string | null;
    category?: string | null;
    created_at: string;
}

export interface MerchantAverage {
    merchant: string;
    visits: number;
    avg_amount: number;
    total: number;
}

export interface MerchantAveragesOptions {
    /** How far back to look, in days. Default 90. */
    sinceDays?: number;
    /** Minimum visit count for a merchant to be included. Default 2. */
    minVisits?: number;
    /** Maximum number of merchants returned. Default 8. */
    max?: number;
    /** Reference "now" — injectable for deterministic tests. Default `new Date()`. */
    now?: Date;
}

function round2(n: number): number {
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Aggregates expense transactions by merchant over a trailing window.
 *
 * - Only real outflows count (isCountableSpend — excludes internal transfers,
 *   card repayments, and manual balance adjustments), so a "merchant" here is
 *   always genuine spend, never a pot/goal move.
 * - Merchant names are grouped case-insensitively (so "Tesco" and "TESCO"
 *   are one merchant) but the returned label uses whichever casing appeared
 *   most often in the window, falling back to the first-seen casing on a tie.
 * - Rows with an empty/null merchant are skipped entirely — there's nothing
 *   useful to group them under.
 */
export function computeMerchantAverages(
    txs: MerchantAverageInputTx[],
    opts?: MerchantAveragesOptions,
): MerchantAverage[] {
    const sinceDays = opts?.sinceDays ?? 90;
    const minVisits = opts?.minVisits ?? 2;
    const max = opts?.max ?? 8;
    const now = opts?.now ?? new Date();
    const cutoff = new Date(now.getTime() - sinceDays * 24 * 60 * 60 * 1000);

    type Bucket = {
        total: number;
        visits: number;
        // display-casing frequency, so the most common casing wins
        casings: Map<string, number>;
        firstSeenCasing: string;
    };
    const byKey = new Map<string, Bucket>();

    for (const tx of txs) {
        const merchantRaw = tx.merchant;
        if (!merchantRaw || typeof merchantRaw !== 'string') continue;
        const merchant = merchantRaw.trim();
        if (!merchant) continue;

        const createdAt = new Date(tx.created_at);
        if (Number.isNaN(createdAt.getTime()) || createdAt < cutoff) continue;

        if (!isCountableSpend({ amount: tx.amount, category: tx.category ?? null })) continue;

        const key = merchant.toLowerCase();
        const amt = Math.abs(Number(tx.amount));
        if (!Number.isFinite(amt)) continue;

        let bucket = byKey.get(key);
        if (!bucket) {
            bucket = { total: 0, visits: 0, casings: new Map(), firstSeenCasing: merchant };
            byKey.set(key, bucket);
        }
        bucket.total += amt;
        bucket.visits += 1;
        bucket.casings.set(merchant, (bucket.casings.get(merchant) ?? 0) + 1);
    }

    const results: MerchantAverage[] = [];
    for (const bucket of byKey.values()) {
        if (bucket.visits < minVisits) continue;

        let bestCasing = bucket.firstSeenCasing;
        let bestCount = -1;
        for (const [casing, count] of bucket.casings) {
            if (count > bestCount) {
                bestCasing = casing;
                bestCount = count;
            }
        }

        results.push({
            merchant: bestCasing,
            visits: bucket.visits,
            avg_amount: round2(bucket.total / bucket.visits),
            total: round2(bucket.total),
        });
    }

    results.sort((a, b) => {
        if (b.visits !== a.visits) return b.visits - a.visits;
        return b.total - a.total;
    });

    return results.slice(0, max);
}
