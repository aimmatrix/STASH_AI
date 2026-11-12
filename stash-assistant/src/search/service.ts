// Task 9.5: the two entries the chat will call (task 10.1 finds, task 10.4 grocery prices), with every gate in front of the
// first fetch, in the app's order (shopping-search/index.ts): switch and key → market → a product named → the person's daily
// count → the service's daily ceiling → search. A search that failed on our side gives the person's count back; the service's
// ceiling is never given back (it has been spent at Parallel).
//
//   disabled            SEARCH_ENABLED is not '1', no PARALLEL_API_KEY, no model that can read pages, a 401/402/403 pause
//                       running, or the service's ceiling reached. No fetch.
//   unsupported_market  not GB / GBP. No fetch, nothing spent.
//   rate_limited        the person's own daily count is spent. No fetch.
//   empty               nothing to search for, or nothing passed the checks.
//   error               the search failed (the person's count is given back).
//
// Rule B: nothing found is stored or reused here. The caller keeps a found price only on that person's basket record.

import type { IsoDay, LlmClient, PriceEvidence } from '../types';
import { isSearchableQuery, type ShoppingOfferV1, type ShoppingRequestV1, type ShoppingStatus } from './contract';
import { GroceryLookupFailed, findGroceryShop, groceryPrice, groceryQuery, type GroceryPriceInput } from './grocery';
import { isSupportedMarket, sanitizeShoppingRequest } from './offers';
import { isBlockedFind } from './blocked';
import { FIND_DEADLINE_MS, FIND_OPTIONS_RESPONSE_MS, FIND_PAGE_READ_TIMEOUT_MS, runShoppingPipeline } from './pipeline';
import {
    countingFetch,
    globalLeft,
    refundPerson,
    searchKey,
    searchLimits,
    searchPaused,
    spendPerson,
    type SearchStore,
} from './quota';

type Env = Record<string, string | undefined>;

/** Rule B. One source of truth: the price book's own switch (searched prices never enter the shared book). */
export { SHARE_SEARCH_PRICES } from '../prices/book';
/**
 * Rule B. 'off': every find and every lookup searches afresh; nothing found earlier is read to skip a search, for anyone.
 * 'user' (built, not on): the caller's `earlier` hook may hand back THAT person's own earlier result. Changes only after Parallel
 * agrees in writing (owner question).
 */
export const SEARCH_REUSE = 'off' as 'off' | 'user';

/** The one place reuse would happen: true only when SEARCH_REUSE is 'user'. */
export function mayReuse(): boolean {
    return SEARCH_REUSE === 'user';
}

export interface SearchDeps {
    env: Env;
    store: SearchStore;
    llm: LlmClient | null;
    /** Injected in tests. Unset = the global fetch, looked up only when a request is really made. */
    fetchImpl?: typeof fetch;
    now?: () => number;
    /**
     * The service's log sink (the router's `deps.log`, which src/log.ts turns into one redacted JSON line). Used for one operator
     * line on a 401/402/403: the status only, never a query, item, person or key. Required, so the line is never dropped.
     */
    log: (line: string) => void;
    /**
     * The person's own earlier results (their basket records), read only when mayReuse(). With SEARCH_REUSE 'off' it is never
     * called. It is keyed by the person, so one person's result can never answer another's.
     */
    earlier?: {
        find?(userId: string, request: ShoppingRequestV1): FindResult | undefined;
        grocery?(userId: string, input: GroceryPriceInput): GroceryLookupResult | undefined;
    };
}

export interface FindResult {
    status: ShoppingStatus;
    offers: ShoppingOfferV1[];
    unconfirmedDelivery: ShoppingOfferV1[];
    /** What was searched (validated), when it got that far. */
    request: ShoppingRequestV1 | null;
}

export type GroceryStatus = 'ok' | 'empty' | 'error' | 'rate_limited' | 'unsupported_market' | 'disabled';

export interface GroceryLookupResult {
    status: GroceryStatus;
    evidence: PriceEvidence | null;
}

const globalFetch: typeof fetch = (input, init) => fetch(input, init);

function modelReads(llm: LlmClient | null): llm is LlmClient & { structured: NonNullable<LlmClient['structured']> } {
    return !!llm && typeof llm.structured === 'function';
}

/** How a find's cap may be sent (task 15.2): see pipeline.ts SEND_CAP_TO_SEARCH and capsForSearch. */
export interface FindOptions {
    /** The request's 'suggested' cap is one the person typed in their find sentence ("around £50"). Default false. */
    typedCap?: boolean;
    /** Override SEND_CAP_TO_SEARCH (the 19.2 live check measures with and without). */
    sendCap?: boolean;
}

/**
 * The person's find, end to end. `today` is the person's own day (their daily count). A find waits longer than the pipeline's
 * defaults (task 15.2): FIND_PAGE_READ_TIMEOUT_MS a page, FIND_DEADLINE_MS in all; the answer is a second message anyway.
 */
export async function findOptions(userId: string, raw: ShoppingRequestV1, today: IsoDay, deps: SearchDeps, opts: FindOptions = {}): Promise<FindResult> {
    const none = (status: ShoppingStatus, request: ShoppingRequestV1 | null = null): FindResult => ({ status, offers: [], unconfirmedDelivery: [], request });
    const now = deps.now ?? Date.now;
    const key = searchKey(deps.env);
    if (!key || !modelReads(deps.llm) || searchPaused(deps.store, now())) return none('disabled');

    const parsed = sanitizeShoppingRequest(raw);
    if (!parsed.ok) return none('empty');
    const request = parsed.request;
    if (!isSupportedMarket(request.country, request.currency)) return none('unsupported_market', request);
    // "girlfriend" or "a gift" names no product: searching it can only find nonsense, so spend nothing.
    if (!isSearchableQuery(request.query)) return none('empty', request);
    // Belt and braces behind the find hook's own refusal (task 15.2): a blocked item is never searched, nothing is spent.
    if (isBlockedFind(request.query)) return none('empty', request);
    if (mayReuse()) {
        const kept = deps.earlier?.find?.(userId, request);
        if (kept) return kept;
    }

    const limits = searchLimits(deps.env);
    if (!spendPerson(deps.store, userId, today, 'finds', 1, limits)) return none('rate_limited', request);
    // After the person's own count, so a person over their cap cannot use this up for everyone.
    if (globalLeft(deps.store, now(), limits) <= 0) {
        refundPerson(deps.store, userId, today, 'finds', 1);
        return none('disabled', request);
    }

    const counting = countingFetch(deps.fetchImpl ?? globalFetch, deps.store, now, limits, deps.log);
    let result;
    try {
        result = await runShoppingPipeline(request, {
            parallelKey: key, llm: deps.llm, fetchImpl: counting.fetch, now,
            deadlineMs: FIND_DEADLINE_MS, pageReadMs: FIND_PAGE_READ_TIMEOUT_MS, optionsResponseMs: FIND_OPTIONS_RESPONSE_MS,
            typedCap: opts.typedCap === true, sendCap: opts.sendCap,
        });
    } catch (e) {
        refundPerson(deps.store, userId, today, 'finds', 1);
        throw e;
    }
    // A provider failure is ours, not a search the person used up.
    if (result.status === 'error') refundPerson(deps.store, userId, today, 'finds', 1);
    return { status: result.status, offers: result.offers, unconfirmedDelivery: result.unconfirmedDelivery, request };
}

/** One grocery item's price at one shop (task 10.4's Parallel rung). Spends one of the person's daily price lookups. */
export async function lookupGroceryPrice(userId: string, input: GroceryPriceInput, deps: SearchDeps): Promise<GroceryLookupResult> {
    const none = (status: GroceryStatus): GroceryLookupResult => ({ status, evidence: null });
    const now = deps.now ?? Date.now;
    const key = searchKey(deps.env);
    if (!key || !modelReads(deps.llm) || searchPaused(deps.store, now())) return none('disabled');
    if (input.country.trim().toUpperCase() !== 'GB') return none('unsupported_market');
    if (!findGroceryShop(input.shop) || !groceryQuery(input.item)) return none('empty');
    // Task 15.2 (owner question 130): alcohol, a vape, tobacco or anything else Stash never searches. The basket line is kept and
    // shown ("No price yet"); nothing is spent and nothing is fetched.
    if (isBlockedFind(input.item)) return none('empty');
    if (mayReuse()) {
        const kept = deps.earlier?.grocery?.(userId, input);
        if (kept) return kept;
    }

    const limits = searchLimits(deps.env);
    if (!spendPerson(deps.store, userId, input.today, 'priceLookups', 1, limits)) return none('rate_limited');
    if (globalLeft(deps.store, now(), limits) <= 0) {
        refundPerson(deps.store, userId, input.today, 'priceLookups', 1);
        return none('disabled');
    }

    const counting = countingFetch(deps.fetchImpl ?? globalFetch, deps.store, now, limits, deps.log);
    try {
        const evidence = await groceryPrice(input, { parallelKey: key, llm: deps.llm, fetchImpl: counting.fetch, now });
        return evidence ? { status: 'ok', evidence } : none('empty');
    } catch (e) {
        refundPerson(deps.store, userId, input.today, 'priceLookups', 1);
        if (e instanceof GroceryLookupFailed) return none('error');
        throw e;
    }
}
