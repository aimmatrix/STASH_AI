// supabase/functions/analyze-bank-statement/freeScan.ts
//
// The free statement-scan allowance: how many, what counts as a scan that
// produced something, and the bounded refund for one that did not. Kept out of
// index.ts (a Deno.serve entrypoint jest cannot import) so jest can pin it —
// see __tests__/analyzeBankStatementFreeScan.test.ts.

import { assertUserRateLimit, type RateWindow } from '../_shared/userRateLimit.ts';

/**
 * Free statement scans per user id, before the Pro gate. Decision 2026-09-28
 * (after the all-Pro promo ends): ONE per user id, anonymous or not. The
 * onboarding scan runs on an anonymous session (lib/plan/statementScan.ts
 * ensureScanSession → signInAnonymously) whose id differs from the account
 * created afterwards, so a user who scans during onboarding still gets one
 * more on their real account, and a user who skipped it has one.
 *
 * It used to be 3 (real accounts) / 1 (anonymous) so honest retries on an
 * unreadable file did not spend the allowance. With one try, a scan that reads
 * nothing is REFUNDED instead (refundFreeStatementScan), bounded per month.
 *
 * KEEP IN LOCKSTEP with the SQL function get_free_tries(), which mirrors this
 * as greatest(1 - onboarding_scan_count, 0). Change one, change both.
 */
export const FREE_STATEMENT_SCANS = 1;

/**
 * Bounds the refund loop: a client looping on garbage files must not turn the
 * refund into unlimited free Gemini calls. Counts REFUNDS per user id (the
 * rate limiter keys on the id we pass); the sixth failed free scan in 30 days
 * stays spent. Same shape as gemini-proxy's 'ai:scan:free:month'.
 */
export const FREE_SCAN_REFUND_BOUND: RateWindow = {
    bucket: 'ai:statement:free:month',
    limit: 5,
    windowSecs: 30 * 24 * 3600,
};

const positive = (value: unknown): boolean => {
    const n = Number(value);
    return Number.isFinite(n) && Math.abs(n) > 0;
};

/**
 * Did this analysis give the user anything to look at? False when the model
 * read no rows: no itemized rows, no subscriptions, no spending with a real
 * amount and no income/spend estimate. A false here means the free scan is
 * refunded — the user saw nothing, so it must not cost their one try.
 */
export function isUsableStatementAnalysis(analysis: unknown): boolean {
    if (!analysis || typeof analysis !== 'object') return false;
    const a = analysis as Record<string, unknown>;
    if (Array.isArray(a.itemized_transactions) && a.itemized_transactions.length > 0) return true;
    if (Array.isArray(a.subscriptions) && a.subscriptions.length > 0) return true;
    if (Array.isArray(a.observed_spending)
        && a.observed_spending.some((row) => positive((row as Record<string, unknown> | null)?.monthly_average))) {
        return true;
    }
    return positive(a.monthly_spend_estimate) || positive(a.monthly_income_estimate);
}

/**
 * The value a refund writes back: one less than the count this request set,
 * never below 0. null when there is nothing to refund.
 */
export function refundedScanCount(spentCount: number): number | null {
    if (!Number.isFinite(spentCount) || spentCount <= 0) return null;
    return Math.max(0, Math.floor(spentCount) - 1);
}

export type FreeScanRefundResult =
    | 'refunded'
    | 'nothing_to_refund'
    | 'bound_reached'
    | 'limiter_error'
    | 'cas_miss'
    | 'error';

interface RefundClient {
    rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
    // deno-lint-ignore no-explicit-any
    from: (table: string) => any;
}

/**
 * Hands back a free scan that produced no usable analysis. Never throws: a
 * refund that fails leaves the scan spent, which is the safe direction.
 *
 * - Over FREE_SCAN_REFUND_BOUND → no refund (the scan stays spent).
 * - Limiter unavailable → no refund (fail closed; unlike gemini-proxy, which
 *   checks BEFORE the scan and so can afford to hand one back).
 * - Otherwise a compare-and-swap from `spentCount` (the value this request's
 *   gate wrote) to one less: if anything moved the counter since, nothing is
 *   written.
 */
export async function refundFreeStatementScan(
    serviceClient: RefundClient,
    userId: string,
    spentCount: number,
    reason: string,
): Promise<FreeScanRefundResult> {
    try {
        const target = refundedScanCount(spentCount);
        if (target === null) return 'nothing_to_refund';

        const limited = await assertUserRateLimit(serviceClient, userId, [FREE_SCAN_REFUND_BOUND]);
        if (limited) {
            const result: FreeScanRefundResult = limited.status === 429 ? 'bound_reached' : 'limiter_error';
            console.warn('[analyze-bank-statement] free scan NOT refunded', { userId, reason, result });
            return result;
        }

        const { data, error } = await serviceClient
            .from('profiles')
            .update({ onboarding_scan_count: target })
            .eq('id', userId)
            .eq('onboarding_scan_count', spentCount)
            .select('id');
        if (error) {
            console.warn('[analyze-bank-statement] free scan refund failed', {
                userId,
                reason,
                error: (error as { message?: string })?.message ?? String(error),
            });
            return 'error';
        }
        if (!Array.isArray(data) || data.length === 0) {
            console.warn('[analyze-bank-statement] free scan refund CAS missed', { userId, reason, spentCount });
            return 'cas_miss';
        }
        console.log('[analyze-bank-statement] free scan refunded', { userId, reason, from: spentCount, to: target });
        return 'refunded';
    } catch (e) {
        console.warn('[analyze-bank-statement] free scan refund threw', {
            userId,
            reason,
            error: e instanceof Error ? e.message : String(e),
        });
        return 'error';
    }
}
