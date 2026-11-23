// Task 9.5: the two entries the chat will call (task 10.1 finds, task 10.4 grocery prices), with every gate in front of the
// first fetch, in the app's order (shopping-search/index.ts): switch and key → market → a product named → the person's daily
// count → the service's daily ceiling → search. A search that failed on our side gives the person's count back; the service's
// ceiling is never given back (it has been spent at Parallel).
//
//   disabled            SEARCH_ENABLED is not '1', no PARALLEL_API_KEY, no model that can read pages, a 401/402/403 pause
//                       running, or the service's ceiling reached. No fetch. Security run A4: also "not now" (nothing spent)
//                       while FINDS_IN_FLIGHT_PER_PERSON of the person's finds run, or the service's PARALLEL_PER_MINUTE is used.
//   busy / ceiling      (finds only; production readiness R7-6) the two "not now" causes with a known end, so the reply can say when:
//                       busy = another of the person's finds is running or the service's minute is used (a minute); ceiling = the
//                       service's daily ceiling reached (tomorrow). Nothing spent for either.
//   unsupported_market  not GB / GBP (with HOME_COUNTRY_ENABLED=1: not one of offers.ts WIDE_MARKETS). No fetch, nothing spent.
//   rate_limited        the person's own daily count is spent, or (guardrails) their Parallel requests for the day are
//                       (PARALLEL_PER_PERSON_DAY), or only the service's reserve is left and they have searched today. No fetch.
//   empty               nothing to search for, nothing passed the checks, or (security run A1) words that read as an
//                       instruction to the model. No fetch for the last.
//   error               the search failed (the person's count is given back; security run A4: at most
//                       FIND_REFUNDS_PER_PERSON_DAY / LOOKUP_REFUNDS_PER_PERSON_DAY times a day once Parallel requests were made).
//
// Rule B (run 8, task 16.1): while shareSearchPrices(env) is on (SEARCH_ENABLED=1 and SHARE_SEARCH_PRICES exactly '1'), a grocery
// lookup first reads the price book's searched rows (a fresh price at that main shop answers with no fetch and nothing spent), and a
// price found through Parallel is written there for everyone: item key, main shop, price, loyalty flag, page address, day seen and
// offer end; never the person, their words or the query. Off: nothing is read or written there (run 7).
//
// Task 16.2, under the same switch: a find's checked options are kept (store/finds.ts) under findReuseKey (the cleaned product words,
// must-haves, cap and scope; never the sentence, never a name), and the same key within FIND_REUSE_HOURS is answered from there for
// anyone: no Parallel request, nothing spent. Off: the store's `finds` is never even read off the store (run 7 exactly).

import type { IsoDay, LlmClient, PriceEvidence } from '../types';
import { itemKeyOf, shareableTypedLabel, searchedUrl, shareSearchPrices, shopKeyOf, titleCoversItemKey, type PriceBook } from '../prices/book';
import { hasAccountLikeText } from '../engine/categoryLibrary';
import { homeCountryOn } from '../features';
import { activeKnowledge } from '../brain/knowledge';
import { FIND_KEY_MAX, FIND_OPTIONS_KEPT, type FindMemory, type KeptFind, type KeptFindOption } from '../store/finds';
import { RECIPIENT_WORDS, isSearchableQuery, withinBounds, type PriceBound, type ShoppingOfferV1, type ShoppingRequestV1, type ShoppingStatus } from './contract';
import { GroceryLookupFailed, findGroceryShop, groceryLookup, groceryQuery, type GroceryPriceInput } from './grocery';
import { isSupportedMarket, priceTextSupports, sanitizeShoppingRequest } from './offers';
import { isBlockedFind } from './blocked';
import { FIND_DEADLINE_MS, FIND_OPTIONS_RESPONSE_MS, FIND_PAGE_READ_TIMEOUT_MS, findWords, runShoppingPipeline } from './pipeline';
import { showableLink } from '../copy/find';
import {
    beginFind,
    burstRoom,
    countingFetch,
    globalLeft,
    heldForOthers,
    personDayCap,
    personRequestsLeft,
    refundFailedSearch,
    refundPerson,
    searchGuardLimits,
    searchKey,
    searchLimits,
    searchPaused,
    spendPerson,
    type SearchStore,
} from './quota';
import { anyLooksLikeInstruction, looksLikeInstruction } from './queryGuard';
import { sharedHostHealth, type HostHealth } from './hostHealth';

type Env = Record<string, string | undefined>;

/** Rule B (run 8). One source of truth: the price book's own switch (SEARCH_ENABLED=1 and SHARE_SEARCH_PRICES exactly '1'). */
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
    /** The real Store also carries `prices` and `finds`: each read only while shareSearchPrices(env) is on. */
    store: SearchStore & { prices?: SearchedPrices; finds?: FindMemory };
    llm: LlmClient | null;
    /** Injected in tests. Unset = the global fetch, looked up only when a request is really made. */
    fetchImpl?: typeof fetch;
    now?: () => number;
    /**
     * The service's log sink (the router's `deps.log`, which src/log.ts turns into one redacted JSON line). Used for one operator
     * line on a 401/402/403: the status only, never a query, item, person or key. Required, so the line is never dropped.
     */
    log: (line: string) => void;
    /** Shops refusing page reads, remembered across finds (search/hostHealth.ts). Unset = the service's shared one. */
    hostHealth?: HostHealth;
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
    /**
     * Task 16.2: the find was answered from memory (status 'ok', `offers` empty): the options kept when it was checked, and when.
     * Each option's price passed rule A (checkedOffer) when it was kept. Absent on every searched answer.
     */
    kept?: { checkedAt: string; options: KeptFindOption[] };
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

/**
 * Model calls one find may need: one reading of the search results and one per page read. The pipeline reads up to 20 pages in a
 * heavy find (measured: 4 searches and 20 page reads), so 21.
 */
export const FIND_MODEL_CALLS = 21;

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
    // Task 16.2. Off (SHARE_SEARCH_PRICES not exactly '1', or search off): `finds` is never read off the store, so this is run 7 exactly.
    const memory = shareSearchPrices(deps.env) ? deps.store.finds : undefined;
    const reuse = memory ? findReusePlace(userId, raw, deps.store, deps.env) : null;
    if (memory && reuse) {
        const kept = keptFindAt(memory, reuse, now());
        if (kept) return kept;
    }
    const key = searchKey(deps.env);
    if (!key || !modelReads(deps.llm) || searchPaused(deps.store, now())) return none('disabled');

    const parsed = sanitizeShoppingRequest(raw);
    if (!parsed.ok) return none('empty');
    const request = parsed.request;
    // HOME_COUNTRY_ENABLED=1 widens the markets (offers.ts WIDE_MARKETS); off, GB / GBP only, as before.
    if (!isSupportedMarket(request.country, request.currency, homeCountryOn(deps.env))) return none('unsupported_market', request);
    // "girlfriend" or "a gift" names no product: searching it can only find nonsense, so spend nothing.
    if (!isSearchableQuery(request.query)) return none('empty', request);
    // Belt and braces behind the find hook's own refusal (task 15.2): a blocked item is never searched, nothing is spent.
    if (isBlockedFind(request.query)) return none('empty', request);
    // Security run A1: words that talk to the model instead of naming a product are never searched, nothing is spent.
    if (looksLikeInstruction(request.query) || anyLooksLikeInstruction(request.mustHaves)) return none('empty', request);
    if (mayReuse()) {
        const kept = deps.earlier?.find?.(userId, request);
        if (kept) return kept;
    }

    const limits = searchLimits(deps.env);
    const guard = searchGuardLimits(deps.env);
    // Security run A4, all before the person's count is spent (no await before spendPerson: findTurn relies on it).
    // '0' turns finds off; another find while FINDS_IN_FLIGHT_PER_PERSON of theirs run, or a full minute for the service, is "not now".
    if (guard.PARALLEL_PER_FIND_MAX <= 0) return none('disabled', request);
    // Guardrails: a find the model could not then read (the person's or the service's model limit is nearly reached) is not started,
    // so no Parallel request is spent on it. FAIL-SAFE: no room = no search; nothing is spent.
    if (deps.llm.room && !deps.llm.room(FIND_MODEL_CALLS)) return none('disabled', request);
    const release = beginFind(deps.store, userId, guard.FINDS_IN_FLIGHT_PER_PERSON);
    // ('0' for either limit turns finds off, so it is 'disabled'; a limit that is only used up for now is 'busy'.)
    if (!release) return none(guard.FINDS_IN_FLIGHT_PER_PERSON > 0 ? 'busy' : 'disabled', request);
    try {
        if (burstRoom(deps.store, now(), guard.PARALLEL_PER_MINUTE) <= 0) return none(guard.PARALLEL_PER_MINUTE > 0 ? 'busy' : 'disabled', request);
        // Guardrails: the person's own Parallel requests for the day are spent, or only the service's reserve is left and they have
        // already searched today (quota.ts heldForOthers). Nothing is spent; it reads as their searches being used for today.
        if (personRequestsLeft(deps.store, userId, now(), guard) <= 0 || heldForOthers(deps.store, userId, now(), limits, guard)) return none('rate_limited', request);
        if (!spendPerson(deps.store, userId, today, 'finds', 1, limits)) return none('rate_limited', request);
        // After the person's own count, so a person over their cap cannot use this up for everyone.
        if (globalLeft(deps.store, now(), limits) <= 0) {
            refundPerson(deps.store, userId, today, 'finds', 1);
            return none('ceiling', request);
        }

        const counting = countingFetch(deps.fetchImpl ?? globalFetch, deps.store, now, limits, deps.log, {
            maxRequests: guard.PARALLEL_PER_FIND_MAX, perMinute: guard.PARALLEL_PER_MINUTE,
            person: { userId, perDay: personDayCap(deps.store, userId, now(), guard) },
        });
        let result;
        try {
            result = await runShoppingPipeline(request, {
                parallelKey: key, llm: deps.llm, fetchImpl: counting.fetch, now,
                deadlineMs: FIND_DEADLINE_MS, pageReadMs: FIND_PAGE_READ_TIMEOUT_MS, optionsResponseMs: FIND_OPTIONS_RESPONSE_MS,
                pageMaxAgeSeconds: 600,
                typedCap: opts.typedCap === true, sendCap: opts.sendCap,
                hostHealth: deps.hostHealth ?? sharedHostHealth,
            });
        } catch (e) {
            refundFailedSearch(deps.store, userId, today, 'finds', counting.made, now(), guard);
            throw e;
        }
        // A provider failure is ours, not a search the person used up: given back, at most FIND_REFUNDS_PER_PERSON_DAY times a day
        // once it has made Parallel requests (security run A4: a search that always fails must not spend the service's without end).
        if (result.status === 'error') refundFailedSearch(deps.store, userId, today, 'finds', counting.made, now(), guard);
        if (memory && reuse && (result.status === 'ok' || result.status === 'partial')) keepFind(memory, reuse, result, now());
        return { status: result.status, offers: result.offers, unconfirmedDelivery: result.unconfirmedDelivery, request };
    } finally {
        release();
    }
}

// ---- finds answered from memory (run 8, task 16.2) ------------------------------------------------------------------------------

/** A kept find answers the same key for this many hours (task 16.2). */
export const FIND_REUSE_HOURS = 24;
/** A find answered from memory older than this many hours says "prices checked yesterday"; younger, no note. */
export const FIND_CHECKED_NOTE_HOURS = 12;
const HOUR_MS = 3_600_000;
/** Product words that name a person when they stand in a key ("girlfriend headphones"); RECIPIENT_WORDS less the ones that are products. */
const PRODUCT_RECIPIENTS: ReadonlySet<string> = new Set(['baby', 'kid', 'kids', 'child', 'children']);

/**
 * The person's own names (first name, surname, contacts), read only to refuse a key or a word that holds one; never stored or sent.
 */
function personNamesOf(store: SearchStore, userId: string): string[] {
    const state = store.get(userId);
    return [
        ...String(state?.profile?.name ?? '').split(/\s+/),
        ...(state ? activeKnowledge(state, 'contact').map((k) => k.key) : []),
    ].filter(Boolean);
}

/**
 * One product phrase as a key keeps it (itemKeyOf), or null when it is blocked or holds a name, a family word or a person word: the
 * typed-label person check of question 120 (shareableTypedLabel, with the asker's own names) must leave it whole. (Not the grocery
 * book's tidyLabel: its two-word name shape refuses most product names, "electric kettle", "wireless headphones".)
 */
function keyWords(words: string, personNames: readonly string[]): string | null {
    if (!words || isBlockedFind(words) || hasAccountLikeText(words)) return null;
    const k = itemKeyOf(words);
    if (!k || shareableTypedLabel(k, personNames) !== k) return null;
    if (k.split(' ').some((w) => RECIPIENT_WORDS.has(w) && !PRODUCT_RECIPIENTS.has(w))) return null;
    return k;
}

const boundKey = (b: PriceBound | null): string => (b ? `${b.minor}${b.inclusive ? '=' : '<'}` : '-');

/**
 * Task 16.2: the key a find is kept and answered under, or null (never kept, never read). Built from what the search really sends
 * (pipeline.ts findWords: the query and must-haves after the same cleaning, and the shop lists it picks), the cap (both bounds), the
 * condition, the quantity, the country and the currency. Never the sentence. FAIL-SAFE: a blocked item, or a word that is a name (the
 * person's own, a contact's, a common given name), a family word or a person word, means no key: that find simply searches.
 */
export function findReuseKey(request: ShoppingRequestV1, personNames: readonly string[] = []): string | null {
    return reuseParts(request, personNames)?.key ?? null;
}

/** findReuseKey's key, with the product phrases it was made from (the query's, then each must-have's) for keepFind's title check. */
function reuseParts(request: ShoppingRequestV1, personNames: readonly string[]): { key: string; phrases: string[] } | null {
    if (isBlockedFind(request.query)) return null;
    const words = findWords(request);
    const query = keyWords(words.query, personNames);
    if (!query) return null;
    const must: string[] = [];
    for (const m of words.mustHaves) {
        const k = keyWords(m, personNames);
        if (!k) return null;
        must.push(k);
    }
    const key = JSON.stringify([
        'find', request.country, request.currency, request.condition, request.quantity, query, [...new Set(must)].sort(), [...words.scopes].sort(),
        boundKey(request.priceMin), boundKey(request.priceMax),
    ]);
    return key.length <= FIND_KEY_MAX ? { key, phrases: [query, ...must] } : null;
}

interface ReusePlace { key: string; phrases: string[]; request: ShoppingRequestV1 }

/** Where a find may be kept or read: the request as the search would see it, and its key; null when it would never be searched. */
function findReusePlace(userId: string, raw: ShoppingRequestV1, store: SearchStore, env: Env): ReusePlace | null {
    const parsed = sanitizeShoppingRequest(raw);
    if (!parsed.ok) return null;
    const request = parsed.request;
    if (!isSupportedMarket(request.country, request.currency, homeCountryOn(env)) || !isSearchableQuery(request.query) || isBlockedFind(request.query)) return null;
    const parts = reuseParts(request, personNamesOf(store, userId));
    return parts ? { ...parts, request } : null;
}

/** The UTC day `ms` falls on (YYYY-MM-DD). */
const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/**
 * The kept answer for this key, or null (then the find searches as before). Only while it is at most FIND_REUSE_HOURS old (never one
 * dated ahead of the clock), and only the options read on or after the day FIND_REUSE_HOURS ago (rule A: a page read lately) that
 * still fit the request's range. A store error is a search, as before.
 */
function keptFindAt(memory: FindMemory, place: ReusePlace, nowMs: number): FindResult | null {
    let row: KeptFind | undefined;
    try { row = memory.get(place.key); } catch { return null; }
    if (!row) return null;
    const age = nowMs - Date.parse(row.checkedAt);
    if (!Number.isFinite(age) || age < 0 || age > FIND_REUSE_HOURS * HOUR_MS) return null;
    const oldest = dayOf(nowMs - FIND_REUSE_HOURS * HOUR_MS);
    const options = row.options.filter((o) => o.seenDay >= oldest && o.seenDay <= dayOf(nowMs)
        && withinBounds(o.totalMinor ?? o.priceMinor, place.request.priceMin, place.request.priceMax));
    if (options.length === 0) return null;
    return { status: 'ok', offers: [], unconfirmedDelivery: [], request: place.request, kept: { checkedAt: row.checkedAt, options } };
}

/** Keeps a searched find's checked options (rule A held for each: checkedOffer) under its key. A store error keeps nothing. */
function keepFind(memory: FindMemory, place: ReusePlace, result: { offers: ShoppingOfferV1[]; unconfirmedDelivery: ShoppingOfferV1[] }, nowMs: number): void {
    const options: KeptFindOption[] = [];
    for (const o of [...result.offers, ...result.unconfirmedDelivery]) {
        if (options.length >= FIND_OPTIONS_KEPT) break;
        if (!checkedOffer(o, place.request)) continue;
        // The link as the reply would show it (tracking words dropped; anything else in the query keeps it out), then host and path.
        const shown = showableLink(o.url);
        const url = shown ? searchedUrl(shown) : null;
        if (!url) continue;
        options.push({
            title: String(o.title ?? '').trim().slice(0, 200), shop: String(o.merchant ?? '').trim().slice(0, 200), priceMinor: o.itemPriceMinor, url,
            seenDay: offerSeenDay(o), deliveryMinor: typeof o.deliveryMinor === 'number' && o.deliveryMinor >= 0 ? o.deliveryMinor : null,
            totalMinor: o.totalComplete && o.totalMinor !== null ? o.totalMinor : null,
        });
    }
    if (options.length === 0) return;
    // Review finding 1 (as 16.1's titleCoversItemKey): every word of the key's product phrases must stand in the title of at least one
    // kept option, so a word the shops do not print (an unrecognised name: "kwabena boateng trainers") is never kept for others. Not
    // covered: the person still gets their own answer; nothing is kept.
    if (!place.phrases.every((phrase) => options.some((o) => titleCoversItemKey(phrase, o.title)))) return;
    try {
        memory.put({ key: place.key, checkedAt: new Date(nowMs).toISOString(), options }, new Date(nowMs - FIND_REUSE_HOURS * HOUR_MS).toISOString());
    } catch {
        // Kept for others, never needed for this person's answer.
    }
}

/**
 * Task 16.2: the find answered from memory, when sharing is on and the store holds this key (no request, nothing spent), else null.
 * Read by the find turn before its own gates, so a kept answer reaches a person whose own searches are spent or while search is
 * paused. Off: `finds` is never read off the store.
 */
export function keptFind(userId: string, raw: ShoppingRequestV1, deps: Pick<SearchDeps, 'env' | 'store' | 'now'>): FindResult | null {
    const memory = shareSearchPrices(deps.env) ? deps.store.finds : undefined;
    if (!memory) return null;
    const place = findReusePlace(userId, raw, deps.store, deps.env);
    return place ? keptFindAt(memory, place, (deps.now ?? Date.now)()) : null;
}

/** The day an offer's page was read (YYYY-MM-DD): Parallel's copy day, else the day it was retrieved. */
export function offerSeenDay(o: ShoppingOfferV1): string {
    return o.evidence.copyDay ?? String(o.evidence.retrievedAt ?? '').slice(0, 10);
}

/**
 * Rule A, checked again before an offer is shown or kept: the price shown is the one the page text shows (priceTextSupports), in the
 * person's currency, read from the product page itself (never a search excerpt), inside the limit. FAIL-SAFE: an offer that fails any
 * of these is left out. (Moved here from brain/findTurn.ts for task 16.2, which re-exports it unchanged.)
 */
export function checkedOffer(o: ShoppingOfferV1, request: ShoppingRequestV1): boolean {
    if (o.currency !== request.currency) return false;
    if (!Number.isSafeInteger(o.itemPriceMinor) || o.itemPriceMinor <= 0) return false;
    if (priceTextSupports(String(o.evidence?.priceText ?? ''), o.itemPriceMinor, o.currency) !== 'ok') return false;
    if (o.evidence.source === 'search_excerpt') return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(offerSeenDay(o))) return false;
    return withinBounds(o.totalComplete && o.totalMinor !== null ? o.totalMinor : o.itemPriceMinor, request.priceMin, request.priceMax);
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
    // Task 16.1. Off (SHARE_SEARCH_PRICES not exactly '1', or search off): the book is not even looked at, so this is run 7 exactly.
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
    // Security run A1: words that talk to the model instead of naming an item are never searched, nothing is spent.
    if (looksLikeInstruction(input.item)) return none('empty');
    if (mayReuse()) {
        const kept = deps.earlier?.grocery?.(userId, input);
        if (kept) return kept;
    }

    const limits = searchLimits(deps.env);
    const guard = searchGuardLimits(deps.env);
    // Security run A4: '0' turns lookups off, and a full minute for the service is "not now"; nothing is spent either way.
    if (guard.PARALLEL_PER_LOOKUP_MAX <= 0 || burstRoom(deps.store, now(), guard.PARALLEL_PER_MINUTE) <= 0) return none('disabled');
    // Guardrails: as in findOptions; one lookup needs one model call.
    if (deps.llm.room && !deps.llm.room(1)) return none('disabled');
    // Guardrails: as in findOptions (the person's own requests for the day, and the service's reserve).
    if (personRequestsLeft(deps.store, userId, now(), guard) <= 0 || heldForOthers(deps.store, userId, now(), limits, guard)) return none('rate_limited');
    if (!spendPerson(deps.store, userId, input.today, 'priceLookups', 1, limits)) return none('rate_limited');
    if (globalLeft(deps.store, now(), limits) <= 0) {
        refundPerson(deps.store, userId, input.today, 'priceLookups', 1);
        return none('disabled');
    }

    const counting = countingFetch(deps.fetchImpl ?? globalFetch, deps.store, now, limits, deps.log, {
        maxRequests: guard.PARALLEL_PER_LOOKUP_MAX, perMinute: guard.PARALLEL_PER_MINUTE,
        person: { userId, perDay: personDayCap(deps.store, userId, now(), guard) },
    });
    try {
        const found = await groceryLookup(input, { parallelKey: key, llm: deps.llm, fetchImpl: counting.fetch, now });
        if (!found) return none('empty');
        if (book && place) {
            // Rule A held (grocery.ts checked the amount is in the page text). A newer search replaces the row; a refusal keeps nothing.
            // Kept only when the page's own title names every word and the size of the key (review finding 1), and the asker's words
            // pass the typed-label rules (finding 4). Their words, the title and their names (first name, surname, contacts) are read
            // for those checks only; none of them is stored.
            const personNames = personNamesOf(deps.store, userId);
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
        // Given back at most LOOKUP_REFUNDS_PER_PERSON_DAY times a day once it has made Parallel requests (security run A4).
        refundFailedSearch(deps.store, userId, input.today, 'priceLookups', counting.made, now(), guard);
        if (e instanceof GroceryLookupFailed) return none('error');
        throw e;
    }
}
