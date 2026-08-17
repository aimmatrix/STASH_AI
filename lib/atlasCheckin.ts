// lib/atlasCheckin.ts
//
// Atlas Check-ins — the IO layer for the "you keep spending £X at Y" nudge.
//
// A check-in row is created server-side when a repeat-merchant pattern is
// detected. A push / dashboard card deep-links into the Atlas chat screen with
// ?checkin=<id>; that screen opens the row, seeds a templated opener (Atlas
// speaks first — no model call), takes the user's answer (typed or a scanned
// receipt) and asks gemini-proxy's `checkin_advise` action for cheaper
// alternatives.
//
// Everything here is pure supabase-js / gemini-proxy plumbing so the screen
// keeps only the conversation logic.
//
// RLS scopes `atlas_checkins` to the owner (select + update own rows), so the
// user_id filters below are belt-and-braces: they match the prevailing style
// for user-scoped tables in this codebase and keep the queries readable, but
// nothing depends on them for security.

import { invokeGeminiProxyRaw } from './gemini_v2';
import { supabase } from './supabase';

// ─── Types ───────────────────────────────────────────────────────────────────

export type CheckinCadence = 'weekly' | 'biweekly' | 'monthly';

export type CheckinStatus =
    | 'pending'
    | 'opened'
    | 'answered'
    | 'advised'
    | 'dismissed';

/** One thing the user says they buy at the merchant. Prices are optional — the
 *  server does the parsing, the client never guesses at "bread £1.20". */
export interface CheckinItem {
    name: string;
    price?: number;
    qty?: number;
}

/** One cheaper alternative returned by `checkin_advise`. */
export interface CheckinAlternative {
    item: string;
    current_est_price: number | null;
    suggestion: string;
    merchant: string;
    merchant_domain: string | null;
    /** Product/search URL. NULL when the server has nothing linkable — the row
     *  then renders as plain text, never as a dead tap target. */
    url: string | null;
    est_price: number | null;
    est_saving_per_cycle: number | null;
    why: string;
}

export interface CheckinAdvice {
    /** 'fair' = honest verdict that the habit is good value and on budget —
     *  the client leads with an affirmation instead of manufactured savings.
     *  Anything else from the server normalizes to 'savings'. */
    verdict: 'fair' | 'savings';
    alternatives: CheckinAlternative[];
    est_monthly_saving: number | null;
    summary: string;
}

/** Budget snapshot handed to the server so "you're on track" is grounded. */
export interface CheckinBudgetContext {
    monthly_income?: number;
    safe_to_spend?: number;
}

export interface AtlasCheckin {
    id: string;
    user_id: string;
    merchant: string;
    merchant_label: string;
    cadence: CheckinCadence;
    avg_amount: number;
    currency_code: string;
    monthly_estimate: number;
    occurrences: number;
    status: CheckinStatus;
    items: CheckinItem[] | null;
    advice: CheckinAdvice | null;
    est_monthly_saving: number | null;
    created_at: string;
    updated_at: string;
}

const CHECKIN_COLUMNS =
    'id, user_id, merchant, merchant_label, cadence, avg_amount, currency_code, monthly_estimate, occurrences, status, items, advice, est_monthly_saving, created_at, updated_at';

// ─── Reads ───────────────────────────────────────────────────────────────────

/**
 * Outcome of a check-in read.
 *
 * The two failure modes are NOT interchangeable and collapsing them to `null`
 * is a real bug: "this row does not exist / is not yours" is permanent and the
 * caller should give up, whereas "the query failed" is usually just a dropped
 * connection and the caller should keep the deep link armed and retry. Reading
 * a network blip as a missing row burns the check-in forever and leaves the
 * user staring at a chat that never says anything.
 */
export type FetchCheckinResult =
    | { ok: true; row: AtlasCheckin | null }
    | { ok: false };

/**
 * Fetch one check-in by id.
 *
 * `ok: true, row: null` = genuinely absent or invisible under RLS (give up).
 * `ok: false`           = the read itself failed (retryable).
 * Never throws: a deep link must not be able to crash the chat screen.
 */
export async function fetchCheckin(
    id: string,
    userId?: string,
): Promise<FetchCheckinResult> {
    if (!id) return { ok: true, row: null };
    try {
        let query = supabase
            .from('atlas_checkins')
            .select(CHECKIN_COLUMNS)
            .eq('id', id);
        if (userId) query = query.eq('user_id', userId);

        // maybeSingle(): no matching row is data=null WITHOUT an error, so a
        // populated `error` really does mean the request failed.
        const { data, error } = await query.maybeSingle();
        if (error) return { ok: false };
        return { ok: true, row: (data as unknown as AtlasCheckin) ?? null };
    } catch {
        return { ok: false };
    }
}

/**
 * The check-ins waiting for an answer, newest first. Powers the dashboard card.
 * Fails soft to [] — an empty card is right, a crashed dashboard is not.
 */
export async function fetchPendingCheckins(
    limit = 3,
    userId?: string,
): Promise<AtlasCheckin[]> {
    try {
        // 60-day horizon mirrors the server sweep (STALE_CHECKIN_DAYS in
        // atlas-checkin/index.ts): even before the cron expires a stale row,
        // the card must not offer a months-old habit snapshot.
        const cutoff = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
        let query = supabase
            .from('atlas_checkins')
            .select(CHECKIN_COLUMNS)
            .in('status', ['pending', 'opened'])
            .gte('created_at', cutoff)
            .order('created_at', { ascending: false })
            .limit(limit);
        if (userId) query = query.eq('user_id', userId);

        const { data, error } = await query;
        if (error || !data) return [];
        return data as unknown as AtlasCheckin[];
    } catch {
        return [];
    }
}

// ─── Writes ──────────────────────────────────────────────────────────────────

/**
 * Move a check-in along its lifecycle, optionally recording what the user said
 * and what Atlas came back with.
 *
 * Returns true on success. Callers deliberately ignore the result for the
 * 'opened' transition (a failed bookkeeping write must not block the
 * conversation) but SHOULD await it for 'answered', which is what stops a
 * failed advice call from losing the user's answer.
 */
export async function updateCheckinStatus(
    id: string,
    status: CheckinStatus,
    extra?: {
        items?: CheckinItem[];
        advice?: CheckinAdvice;
        est_monthly_saving?: number | null;
    },
): Promise<boolean> {
    if (!id) return false;
    try {
        // updated_at is trigger-maintained; the column-level GRANT UPDATE only
        // covers (status, items, advice, est_monthly_saving) — sending more fails.
        const patch: Record<string, unknown> = { status };
        if (extra?.items !== undefined) patch.items = extra.items;
        if (extra?.advice !== undefined) patch.advice = extra.advice;
        if (extra?.est_monthly_saving !== undefined) {
            patch.est_monthly_saving = extra.est_monthly_saving;
        }

        const { error } = await supabase
            .from('atlas_checkins')
            .update(patch)
            .eq('id', id);
        return !error;
    } catch {
        return false;
    }
}

// ─── Advice (gemini-proxy `checkin_advise`) ──────────────────────────────────

function toFiniteOrNull(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Google Search grounding hands back `vertexaisearch.cloud.google.com/
 * grounding-api-redirect/<token>` hops rather than the retailer's own URL.
 * Two things are wrong with persisting one of those here:
 *
 *   1. It EXPIRES. Unlike a product card rendered once and thrown away, a
 *      check-in's advice is written to `atlas_checkins.advice` and re-read
 *      later — a stored redirect token is a dead link by then.
 *   2. Skimlinks cannot attribute a click through a Google redirect, and
 *      wrapping one would break the hop and monetize nothing (the same reason
 *      lib/productSuggestions.ts refuses to wrapAffiliate its grounded links —
 *      that logic is inline there, with no shared helper to reuse).
 *
 * So a grounding redirect is treated as "no URL": the renderer then builds a
 * stable merchant/search URL from the suggestion + merchant via buildProductUrl,
 * which keeps working forever and is affiliate-attributable.
 */
function isGroundingRedirect(url: URL): boolean {
    const host = url.hostname.toLowerCase();
    return host === 'vertexaisearch.cloud.google.com'
        || host.endsWith('.vertexaisearch.cloud.google.com')
        || /grounding-api-redirect/i.test(url.pathname);
}

function toHttpUrlOrNull(value: unknown): string | null {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return null;
    try {
        if (isGroundingRedirect(new URL(value))) return null;
    } catch {
        // Unparseable → not a URL we are willing to persist or hand to a tap.
        return null;
    }
    return value;
}

/** Coerce whatever the proxy returned into a well-formed CheckinAdvice. */
function normalizeAdvice(raw: unknown): CheckinAdvice {
    const src = (raw ?? {}) as {
        verdict?: unknown;
        alternatives?: unknown;
        est_monthly_saving?: unknown;
        summary?: unknown;
    };

    const alternatives: CheckinAlternative[] = Array.isArray(src.alternatives)
        ? (src.alternatives as Record<string, unknown>[])
            .map((a) => ({
                item: typeof a?.item === 'string' ? a.item : '',
                current_est_price: toFiniteOrNull(a?.current_est_price),
                suggestion: typeof a?.suggestion === 'string' ? a.suggestion : '',
                merchant: typeof a?.merchant === 'string' ? a.merchant : '',
                merchant_domain:
                    typeof a?.merchant_domain === 'string' ? a.merchant_domain : null,
                url: toHttpUrlOrNull(a?.url),
                est_price: toFiniteOrNull(a?.est_price),
                est_saving_per_cycle: toFiniteOrNull(a?.est_saving_per_cycle),
                why: typeof a?.why === 'string' ? a.why : '',
            }))
            // A row with nothing to name is not a suggestion.
            .filter((a) => !!a.suggestion)
        : [];

    return {
        verdict: src.verdict === 'fair' ? 'fair' : 'savings',
        alternatives,
        est_monthly_saving: toFiniteOrNull(src.est_monthly_saving),
        summary: typeof src.summary === 'string' ? src.summary : '',
    };
}

/**
 * Ceiling on the advice round trip. The proxy does a live product lookup per
 * item, so it is legitimately slow — but supabase.functions.invoke has NO
 * timeout of its own, so without this a stalled request leaves the chat screen
 * spinning and the interview armed forever.
 */
export const CHECKIN_ADVICE_TIMEOUT_MS = 90_000;

/** Thrown when the advice call outruns CHECKIN_ADVICE_TIMEOUT_MS. */
export const CHECKIN_TIMEOUT = 'CHECKIN_TIMEOUT';

/**
 * Race a request against the timeout.
 *
 * NOTE: this frees the CALLER, it does not cancel the request — neither
 * invokeGeminiProxyRaw nor invokeAuthedFunction forwards an AbortSignal to
 * supabase.functions.invoke, so the in-flight fetch runs to completion in the
 * background and its result is discarded. That is the honest trade here: the
 * alternative is threading a signal through two shared helpers on the hot
 * gemini-proxy path for every other caller's sake.
 */
async function withCheckinTimeout<T>(work: Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            work,
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error(CHECKIN_TIMEOUT)), CHECKIN_ADVICE_TIMEOUT_MS);
            }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

/**
 * Ask the server for cheaper alternatives to what the user buys at this
 * merchant. Pro-only — a free caller gets the standard 402, which
 * invokeGeminiProxyRaw surfaces as `Error('PRO_REQUIRED')` for the screen's
 * gate flow. Every other failure throws too; the screen keeps the answer
 * persisted as 'answered' and offers a retry.
 */
export async function requestCheckinAdvice(
    checkin: Pick<
        AtlasCheckin,
        'merchant_label' | 'cadence' | 'avg_amount' | 'currency_code' | 'monthly_estimate'
    >,
    items: CheckinItem[],
    language?: string,
    budgetContext?: CheckinBudgetContext,
): Promise<CheckinAdvice> {
    // Only forward positive finite numbers — the server treats the block as
    // optional and a 0/NaN income would poison the fairness judgment.
    const budget: CheckinBudgetContext = {};
    if (budgetContext?.monthly_income != null && Number.isFinite(budgetContext.monthly_income) && budgetContext.monthly_income > 0) {
        budget.monthly_income = budgetContext.monthly_income;
    }
    if (budgetContext?.safe_to_spend != null && Number.isFinite(budgetContext.safe_to_spend) && budgetContext.safe_to_spend > 0) {
        budget.safe_to_spend = budgetContext.safe_to_spend;
    }

    const { result, data } = await withCheckinTimeout(
        invokeGeminiProxyRaw('checkin_advise', {
            checkin: {
                merchant_label: checkin.merchant_label,
                cadence: checkin.cadence,
                avg_amount: checkin.avg_amount,
                currency_code: checkin.currency_code,
                monthly_estimate: checkin.monthly_estimate,
            },
            items,
            ...(language ? { language } : {}),
            ...(Object.keys(budget).length > 0 ? { budget_context: budget } : {}),
        }),
    );

    // The proxy answers either with the payload inlined on the envelope or as a
    // JSON string in `result` (scan_receipt_items does the latter). Accept both
    // so a server-side shape choice can't break the client.
    if (data && Array.isArray((data as { alternatives?: unknown }).alternatives)) {
        return normalizeAdvice(data);
    }
    try {
        const str = typeof result === 'string' ? result : JSON.stringify(result);
        return normalizeAdvice(JSON.parse(str));
    } catch {
        return normalizeAdvice(null);
    }
}
