/**
 * Atlas Nearby: one lifetime free search for a free user (owner decision
 * 2026-09-28, for the end of the all-Pro promo on 1 Oct). Pure decisions only,
 * so jest can cover them; gemini-proxy does the I/O.
 *
 * Flow (gemini-proxy atlas_chat):
 *  1. PEEK free_action_usage when a free user sends coordinates. Unspent opens
 *     the tool for this turn; spent or an unreadable ledger stays 'upsell'.
 *     Nothing is spent here: a free user with the pin on who asks something
 *     unrelated keeps the try.
 *  2. CONSUME (consume_free_try) only when find_nearby_food is about to run,
 *     once per request. Anything but an explicit allow means no Places call.
 *  3. SETTLE when the reply is known: a venues card keeps the try spent;
 *     nothing to show (every search failed or matched nothing, or the request
 *     failed) hands it back with refund_free_try.
 *
 * Group chat nearby stays Pro-only and never reaches this.
 */

/** Ledger key in free_action_usage, shared with consume_free_try / refund_free_try. */
export const NEARBY_FREE_TRY_ACTION = 'nearby_free_lifetime';

/**
 * Bounds the refund-on-nothing loop: allowed consumptions per user per 30
 * days. Each allowed try can make up to two billed Places searches, and a try
 * that finds nothing is handed back, so without this a free user could search
 * forever by asking for things that never match. Over it, the try stays spent.
 */
export const NEARBY_FREE_TRY_LOOP_WINDOW = {
    bucket: 'ai:nearby:free:month',
    limit: 3,
    windowSecs: 30 * 24 * 3600,
} as const;

export interface NearbyFreeTryPeek {
    isPro: boolean;
    /** free_action_usage.used for this action; null/undefined when there is no row. */
    peekUsed: unknown;
    /** The ledger read failed (error or throw). */
    peekError: boolean;
}

export interface NearbyFreeTryDecision {
    mode: 'on' | 'upsell';
    /** The tool is open only because of the free try; running it must consume it. */
    freeTry: boolean;
    /** The ledger says the try is already spent. */
    spent: boolean;
}

export function resolveNearbyFreeTry(input: NearbyFreeTryPeek): NearbyFreeTryDecision {
    if (input.isPro) return { mode: 'on', freeTry: false, spent: false };
    // Fail closed: never a free Places call on a plumbing miss.
    if (input.peekError) return { mode: 'upsell', freeTry: false, spent: false };
    const used = input.peekUsed;
    if (used == null) return { mode: 'on', freeTry: true, spent: false };
    if (typeof used !== 'number' || !Number.isFinite(used)) {
        // A row we cannot read is not proof the try is unspent.
        return { mode: 'upsell', freeTry: false, spent: false };
    }
    return used >= 1
        ? { mode: 'upsell', freeTry: false, spent: true }
        : { mode: 'on', freeTry: true, spent: false };
}

export type FreeTryConsumeOutcome = 'allowed' | 'spent' | 'unavailable';

/**
 * consume_free_try returns table(allowed, used_count, cap_count). Only an
 * explicit allowed:true lets the search run. An RPC error or a missing row is
 * 'unavailable' (plumbing); allowed:false is 'spent' (the RPC also fails closed
 * that way on bad input or a missing profile).
 */
export function classifyFreeTryConsume(result: { error: unknown; data: unknown }): FreeTryConsumeOutcome {
    if (result.error) return 'unavailable';
    const row = Array.isArray(result.data) ? result.data[0] : result.data;
    if (!row || typeof row !== 'object') return 'unavailable';
    return (row as { allowed?: unknown }).allowed === true ? 'allowed' : 'spent';
}

/**
 * The loop bound, read from assertUserRateLimit's Response status (null = under
 * the limit). 429: over it, the try stays spent. Anything else (503 = limiter
 * down) is transient: hand the try back and fail this search.
 */
export function classifyFreeTryLoopBound(limiterStatus: number | null): 'ok' | 'spent' | 'unavailable' {
    if (limiterStatus == null) return 'ok';
    return limiterStatus === 429 ? 'spent' : 'unavailable';
}

/**
 * What find_nearby_food answers when the free try did not allow a search.
 * 'unavailable' mirrors executeNearbyFoodSearch's own Places failure, so the
 * reply guard shows the usual "temporarily unavailable" line. 'spent' switches
 * the reply state to the upsell variant.
 */
export function nearbyFreeTryRefusal(outcome: 'spent' | 'unavailable'): {
    payload: { error: string; note: string };
    replyMode: 'on' | 'upsell';
} {
    if (outcome === 'unavailable') {
        return {
            payload: {
                error: 'places_search_unavailable',
                note: 'Tell the user honestly that live nearby search is unavailable right now. Do NOT invent venues.',
            },
            replyMode: 'on',
        };
    }
    return {
        payload: {
            error: 'pro_required',
            note: 'This account has already used its free nearby search. Tell the user in one friendly sentence that live nearby search is part of Stash Pro. Do NOT invent venues.',
        },
        replyMode: 'upsell',
    };
}

/**
 * Where the request left the try: 'held' = consumed this request and not yet
 * settled; 'spent' = spent and staying spent (earlier request, the RPC said no,
 * or the loop bound); null = never touched.
 */
export type NearbyFreeTryLedger = 'held' | 'spent' | null;

/**
 * Settle at the end of a request that produced a reply. The try is kept only
 * when the user got a venues card (places_data): every search erroring or
 * matching nothing means they saw nothing, so it goes back. A request that
 * throws refunds a held try in the catch instead.
 */
export function settleNearbyFreeTry(ledger: NearbyFreeTryLedger, placesShown: boolean): {
    refund: boolean;
    /** Add nearby_free_try: 'spent' to the response. */
    reportSpent: boolean;
} {
    if (ledger === 'held') {
        return placesShown ? { refund: false, reportSpent: true } : { refund: true, reportSpent: false };
    }
    return { refund: false, reportSpent: ledger === 'spent' };
}
