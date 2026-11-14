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
// Rule B (run 8, task 16.1): while shareSearchPrices(env) is on (SEARCH_ENABLED=1 and SHARE_SEARCH_PRICES not '0'), a grocery
// lookup first reads the price book's searched rows (a fresh price at that main shop answers with no fetch and nothing spent), and a
// price found through Parallel is written there for everyone: item key, main shop, price, loyalty flag, page address, day seen and
// offer end; never the person, their words or the query. Off: nothing is read or written there (run 7). Finds store nothing.

import type { IsoDay, LlmClient, PriceEvidence } from '../types';
import { itemKeyOf, shareSearchPrices, shopKeyOf, type PriceBook } from '../prices/book';
import { activeKnowledge } from '../brain/knowledge';
import { isSearchableQuery, type ShoppingOfferV1, type ShoppingRequestV1, type ShoppingStatus } from './contract';
import { GroceryLookupFailed, findGroceryShop, groceryLookup, groceryQuery, type GroceryPriceInput } from './grocery';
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

/** Rule B (run 8). One source of truth: the price book's own switch (SEARCH_ENABLED=1 and SHARE_SEARCH_PRICES not '0'). */
export { shareSearchPrices } from '../prices/book';
/**
 * The per-person `earlier` hook of run 7. 'off': it is never called. 'user' (built, not on): the hook may hand back THAT person's own
 * earlier result. Run 8's reuse across people is not this hook: it is the price book's searched rows, under shareSearchPrices(env).
 */
export const SEARCH_REUSE = 'off' as 'off' | 'user';

/** The one place reuse would happen: true only when SEARCH_REUSE is 'user'. */
export function mayReuse(): boolean {
    return SEARCH_REUSE === 'user';
}

/** The part of the price book a grocery lookup uses (task 16.1). The real Store's `prices` has it. */
export type SearchedPrices = Pick<PriceBook, 'findSearched' | 'addSearched'>;

export interface SearchDeps {
    env: Env;
    /** The real Store also carries `prices`: read only while shareSearchPrices(env) is on. */
    store: SearchStore & { prices?: SearchedPrices };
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

/** Where a grocery lookup's searched price is kept (task 16.1): the main shop's key and the item key, or null (never stored or read). */
function searchedPlace(input: GroceryPriceInput): { shopKey: string; itemKey: string } | null {
    if (input.country.trim().toUpperCase() !== 'GB' || isBlockedFind(input.item)) return null;
    const shop = findGroceryShop(input.shop);
    const query = groceryQuery(input.item);
    if (!shop || !query) return null;
    // Always the MAIN shop ('TESCO' for Tesco Express too): an online price is never a small format's.
    const shopKey = shopKeyOf(shop.name);
    const itemKey = itemKeyOf(query);
    return shopKey && itemKey ? { shopKey, itemKey } : null;
}

/**
 * One grocery item's price at one shop (task 10.4's Parallel rung). Spends one of the person's daily price lookups, unless a fresh
 * searched price is in the price book (task 16.1, sharing on): that answers with no fetch and nothing spent.
 */
export async function lookupGroceryPrice(userId: string, input: GroceryPriceInput, deps: SearchDeps): Promise<GroceryLookupResult> {
    const none = (status: GroceryStatus): GroceryLookupResult => ({ status, evidence: null });
    const now = deps.now ?? Date.now;
    // Task 16.1. Off (SHARE_SEARCH_PRICES=0, or search off): the book is not even looked at, so this is run 7 exactly.
    const book = shareSearchPrices(deps.env) ? deps.store.prices : undefined;
    const place = book ? searchedPlace(input) : null;
    if (book && place) {
        let kept: PriceEvidence | null = null;
        try {
            kept = book.findSearched({ country: 'GB', ...place, today: input.today });
        } catch {
            kept = null; // the book is evidence, never needed: a store error is a search as before
        }
        if (kept) {
            const shop = findGroceryShop(input.shop);
            return { status: 'ok', evidence: shop ? { ...kept, shop: shop.name } : kept };
        }
    }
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
        const found = await groceryLookup(input, { parallelKey: key, llm: deps.llm, fetchImpl: counting.fetch, now });
        if (!found) return none('empty');
        if (book && place) {
            // Rule A held (grocery.ts checked the amount is in the page text). A newer search replaces the row; a refusal keeps nothing.
            // Kept only when the page's own title names every word and the size of the key (review finding 1), and the asker's words
            // pass the typed-label rules (finding 4). Their words, the title and their names (first name, surname, contacts) are read
            // for those checks only; none of them is stored.
            const state = deps.store.get(userId);
            const personNames = [
                ...String(state?.profile?.name ?? '').split(/\s+/),
                ...(state ? activeKnowledge(state, 'contact').map((k) => k.key) : []),
            ].filter(Boolean);
            try {
                book.addSearched({
                    country: 'GB', ...place, evidence: found.evidence, loyaltyEnds: found.loyaltyEnds, today: input.today,
                    title: found.title, said: input.item, personNames,
                });
            } catch {
                // The book is shared evidence, never needed for this person's answer.
            }
        }
        return { status: 'ok', evidence: found.evidence };
    } catch (e) {
        refundPerson(deps.store, userId, input.today, 'priceLookups', 1);
        if (e instanceof GroceryLookupFailed) return none('error');
        throw e;
    }
}
