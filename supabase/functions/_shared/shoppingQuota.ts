// supabase/functions/_shared/shoppingQuota.ts
//
// Who may run a shop search, and giving a search back when the user got nothing
// for it. Pure of Deno (the client is injected) so jest can drive it; index.ts
// only calls admitSearch and refundFailedSearch.
//
// ── Limits (every one is rate_limit_hit or consume_free_action: no migration) ──
//
//   burst        3 per user per 60 s window   shopping_search_burst   never given back
//   free count   15 per user, rolling 24 h    consume_free_action     given back on a failed search (below)
//   user ceiling 20 free / 100 Pro, UTC day   shopping_search_user /  never given back: the hard per-user
//                                             shopping_search_pro     bound, whatever the free count says
//   global       2,000 per UTC day            shopping_search_global  never given back
//
// rate_limit_hit windows are fixed (floor(epoch / window)), so "per 60 s" is per
// clock minute and "per day" is the UTC day. It counts every call, allowed or not.
//
// The user ceiling runs for EVERYONE. consume_free_action answers a user with no
// profiles row "allowed" without counting anything, and skips Pro users, so the
// free count alone bounds neither. 20 = the free count (15) + the most failed
// searches given back in a day (3) + 2 spare.
//
// ── Giving a search back ─────────────────────────────────────────────────────
//
// A search that failed before any Parallel request was sent cost nothing, so it
// is given back freely. One that sent a request has already paid Parallel (and
// usually the model), so at most MAX_PAID_REFUNDS_PER_DAY of those are given back
// per user per UTC day. The refund is counted in its own bucket BEFORE the count
// is given back; a bucket that cannot be read or saved means no refund.
//
// consume_free_action has no refund twin and adding one needs a migration, so
// refundDailySearch writes free_action_usage directly (service role only). The
// update is conditional on the value just read, so a concurrent search can only
// cost a missed refund, never a double one. Best-effort: a failed refund must not
// fail the reply.

import {
    GLOBAL_DAILY_SEARCH_CEILING,
    PRO_DAILY_SEARCH_CEILING,
    ceilingVerdict,
    quotaVerdict,
} from './shoppingOffers.ts';

interface QuotaClient {
    from(table: string): any;
}

/** A Supabase service client: rpc for the meters, from for the refund write. */
export interface AdmissionClient extends QuotaClient {
    rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
}

/** consume_free_action is key-agnostic (free_action_usage.action is plain text, no CHECK constraint). */
export const QUOTA_ACTION = 'shopping_search';
/** Per user per rolling 24h. One search costs up to ~$0.02 in Parallel plus Gemini. */
export const DAILY_SEARCH_CAP = 15;

export const BURST_BUCKET = 'shopping_search_burst';
export const BURST_LIMIT = 3;
export const BURST_WINDOW_SECS = 60;

/** Free users' hard per-user ceiling, never refunded. Kept apart from Pro's so Pro's count is unchanged. */
export const USER_CEILING_BUCKET = 'shopping_search_user';
export const FREE_DAILY_SEARCH_CEILING = 20;
export const PRO_CEILING_BUCKET = 'shopping_search_pro';

/** One counter for everyone, so the whole service has a daily spend limit whoever is calling. */
export const GLOBAL_CEILING_BUCKET = 'shopping_search_global';
export const GLOBAL_CEILING_KEY = 'global';

export const REFUND_BUCKET = 'shopping_search_refund';
export const MAX_PAID_REFUNDS_PER_DAY = 3;

export const DAY_WINDOW_SECS = 86_400;

export async function refundDailySearch(client: QuotaClient, userId: string, action: string): Promise<boolean> {
    try {
        const { data, error } = await client
            .from('free_action_usage')
            .select('used')
            .eq('user_id', userId)
            .eq('action', action)
            .maybeSingle();
        if (error || typeof data?.used !== 'number' || data.used <= 0) return false;
        const { error: updateError } = await client
            .from('free_action_usage')
            .update({ used: data.used - 1 })
            .eq('user_id', userId)
            .eq('action', action)
            .eq('used', data.used);
        return !updateError;
    } catch {
        return false;
    }
}

async function hit(client: AdmissionClient, bucket: string, key: string, limit: number, windowSecs: number) {
    try {
        return ceilingVerdict(await client.rpc('rate_limit_hit', {
            p_bucket: bucket,
            p_ip: key,
            p_limit: limit,
            p_window_secs: windowSecs,
        }));
    } catch {
        return 'unavailable' as const;
    }
}

export type Admission =
    /** Go ahead. `spentDailySearch`: the free count was spent, so a failed search may give it back. */
    | { kind: 'admitted'; spentDailySearch: boolean }
    /** Burst, free count or user ceiling: the function's existing 'rate_limited' reply. */
    | { kind: 'rate_limited'; limit: 'burst' | 'daily' | 'user_ceiling' }
    /** The global ceiling: the service is out for today, not this user ('disabled'). */
    | { kind: 'service_full' }
    /** A meter could not answer: fail closed (503 quota_check_unavailable). */
    | { kind: 'unavailable'; check: 'burst' | 'daily' | 'user_ceiling' | 'global' };

/**
 * Every meter, in order, before anything is spent on providers. Fail-closed: a meter that cannot answer
 * stops the search. A free count spent before a later meter says no is given back (nothing was sent to
 * Parallel, so it is free).
 */
export async function admitSearch(client: AdmissionClient, userId: string): Promise<Admission> {
    // 1. Burst, before the daily count is touched: a script hammering the endpoint spends nothing of its own.
    const burst = await hit(client, BURST_BUCKET, userId, BURST_LIMIT, BURST_WINDOW_SECS);
    if (burst === 'unavailable') return { kind: 'unavailable', check: 'burst' };
    if (burst === 'denied') return { kind: 'rate_limited', limit: 'burst' };

    // 2. The free daily count (Pro is unmetered here).
    let quota: ReturnType<typeof quotaVerdict>;
    try {
        const { data, error } = await client.rpc('consume_free_action', {
            p_user_id: userId,
            p_action: QUOTA_ACTION,
            p_cap: DAILY_SEARCH_CAP,
        });
        quota = error ? 'unavailable' : quotaVerdict(data, DAILY_SEARCH_CAP);
    } catch {
        quota = 'unavailable';
    }
    if (quota === 'unavailable') return { kind: 'unavailable', check: 'daily' };
    if (quota === 'denied') return { kind: 'rate_limited', limit: 'daily' };
    const spentDailySearch = quota === 'metered';
    const giveBack = async () => {
        if (spentDailySearch) await refundDailySearch(client, userId, QUOTA_ACTION);
    };

    // 3. The hard per-user ceiling, for everyone.
    const pro = quota === 'unmetered';
    const ceiling = await hit(
        client,
        pro ? PRO_CEILING_BUCKET : USER_CEILING_BUCKET,
        userId,
        pro ? PRO_DAILY_SEARCH_CEILING : FREE_DAILY_SEARCH_CEILING,
        DAY_WINDOW_SECS,
    );
    if (ceiling !== 'allowed') {
        await giveBack();
        return ceiling === 'denied' ? { kind: 'rate_limited', limit: 'user_ceiling' } : { kind: 'unavailable', check: 'user_ceiling' };
    }

    // 4. Global, after the per-user checks, so a user already over their own limits cannot use it up for everyone.
    const global = await hit(client, GLOBAL_CEILING_BUCKET, GLOBAL_CEILING_KEY, GLOBAL_DAILY_SEARCH_CEILING, DAY_WINDOW_SECS);
    if (global !== 'allowed') {
        await giveBack();
        return global === 'denied' ? { kind: 'service_full' } : { kind: 'unavailable', check: 'global' };
    }
    return { kind: 'admitted', spentDailySearch };
}

export type RefundOutcome = 'refunded' | 'refund_limit' | 'unavailable' | 'not_refunded';

/**
 * Give back the free count of a search the user got nothing from. Call only when admitSearch said
 * spentDailySearch. `parallelRequests` = Parallel requests actually sent for this search (0 = it cost
 * nothing, so the refund is free and not counted).
 */
export async function refundFailedSearch(
    client: AdmissionClient,
    userId: string,
    parallelRequests: number,
): Promise<RefundOutcome> {
    if (parallelRequests > 0) {
        // Saved first: if the count is given back and this is never recorded, the cap is not a cap.
        const allowed = await hit(client, REFUND_BUCKET, userId, MAX_PAID_REFUNDS_PER_DAY, DAY_WINDOW_SECS);
        if (allowed === 'unavailable') return 'unavailable';
        if (allowed === 'denied') return 'refund_limit';
    }
    return (await refundDailySearch(client, userId, QUOTA_ACTION)) ? 'refunded' : 'not_refunded';
}
