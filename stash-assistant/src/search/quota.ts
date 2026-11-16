// Task 9.5: who may search, and how much. New here (the app's shoppingQuota.ts refunded a Supabase counter; the idea kept is
// "a search the person got nothing from because WE failed is given back", and "the global ceiling is never given back").
//
//  - Off unless SEARCH_ENABLED=1 AND a PARALLEL_API_KEY is set: every entry then answers 'disabled' before any fetch.
//  - Per person per day (their own day): SEARCH_PER_PERSON_DAY finds, PRICE_LOOKUPS_PER_PERSON_DAY grocery items, counted in
//    UserState.searchUse and saved BEFORE the first fetch, so a restart mid-search never hands the count back.
//  - The whole service per UTC day: PARALLEL_DAILY_CEILING Parallel requests (every search and extract call), counted in store
//    meta one request at a time, each saved before the request leaves (countingFetch).
//  - Parallel answering 401, 402 or 403 (bad key, no credit) switches search off for AUTH_PAUSE_MS, saved in store meta, with
//    one operator log line that carries the status only: never the query, the item, the shop or a person.
//
// The module takes a small store interface (SearchStore) instead of importing the store, so it can be tested on a plain object
// and the real Store (types.ts) fits it as it is.
//
// SAFE DIRECTION throughout: when a count cannot be read or saved, the search does not run (no fetch). The cost is one "not now"
// line, never an unmetered search.

import { featureOn, providerAllowed, searchLimits, type SearchLimits } from '../features';
import type { IsoDay, SearchMeta, SearchUse, UserState } from '../types';

type Env = Record<string, string | undefined>;

/** How long search stays off after Parallel says the key or the account is not good (401 / 402 / 403). */
export const AUTH_PAUSE_MS = 60 * 60 * 1000;

/** What the search code needs from the store. The real Store has all four. */
export interface SearchStore {
    get(userId: string): UserState | undefined;
    put(state: UserState): void;
    getMeta(): { search?: SearchMeta };
    setMeta(patch: { search: SearchMeta }): void;
}

/** What a person's daily count is spent on. */
export type PersonSpend = 'finds' | 'priceLookups';

/** The key, when search may run at all: SEARCH_ENABLED exactly '1' and a non-empty PARALLEL_API_KEY. Null = disabled. */
export function searchKey(env: Env): string | null {
    if (!featureOn(env, 'SEARCH_ENABLED')) return null;
    // Security run S2.1 (PROVIDER_GUARD=1 only): Parallel not on CONFIRMED_PROVIDERS = search answers as it does with no key.
    // FAIL-SAFE (calling a provider): unsure = not confirmed = not called.
    if (!providerAllowed(env, 'parallel')) return null;
    const key = env.PARALLEL_API_KEY?.trim();
    return key ? key : null;
}

const LIMIT_OF: Record<PersonSpend, keyof SearchLimits> = {
    finds: 'SEARCH_PER_PERSON_DAY',
    priceLookups: 'PRICE_LOOKUPS_PER_PERSON_DAY',
};

/** The person's use for `day`: a count from another day starts again at zero. */
export function useFor(use: SearchUse | undefined, day: IsoDay): SearchUse {
    if (!use || use.day !== day) return { day, finds: 0, priceLookups: 0 };
    const n = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : Number.MAX_SAFE_INTEGER);
    // A count that is not a whole number reads as spent (SAFE DIRECTION), never as zero.
    return { day, finds: n(use.finds), priceLookups: n(use.priceLookups) };
}

/** How many more of `kind` the person has left today. */
export function personLeft(use: SearchUse | undefined, day: IsoDay, kind: PersonSpend, limits: SearchLimits): number {
    return Math.max(0, limits[LIMIT_OF[kind]] - useFor(use, day)[kind]);
}

/**
 * Spend `n` of the person's `kind` for `day`, read fresh from the store and saved at once. False (nothing spent) when there is
 * not room for all `n`, or the person is not in the store.
 */
export function spendPerson(store: SearchStore, userId: string, day: IsoDay, kind: PersonSpend, n: number, limits: SearchLimits): boolean {
    const state = store.get(userId);
    if (!state || !(n > 0)) return false;
    const use = useFor(state.searchUse, day);
    if (use[kind] + n > limits[LIMIT_OF[kind]]) return false;
    state.searchUse = { ...use, [kind]: use[kind] + n };
    store.put(state);
    return true;
}

/** Give back `n` the person got nothing for because the search failed on our side. Only today's count; never below zero. */
export function refundPerson(store: SearchStore, userId: string, day: IsoDay, kind: PersonSpend, n: number): void {
    const state = store.get(userId);
    if (!state || !state.searchUse || state.searchUse.day !== day || !(n > 0)) return;
    const use = useFor(state.searchUse, day);
    state.searchUse = { ...use, [kind]: Math.max(0, use[kind] - n) };
    store.put(state);
}

/** The UTC day of a wall-clock time. */
export function utcDay(nowMs: number): IsoDay {
    return new Date(nowMs).toISOString().slice(0, 10);
}

/** The service's Parallel use for today (UTC), keeping a pause that is still running. */
export function globalFor(meta: SearchMeta | undefined, nowMs: number): SearchMeta {
    const day = utcDay(nowMs);
    const pause = typeof meta?.pausedUntilMs === 'number' && meta.pausedUntilMs > nowMs ? { pausedUntilMs: meta.pausedUntilMs } : {};
    if (!meta || meta.day !== day) return { day, requests: 0, ...pause };
    const requests = typeof meta.requests === 'number' && Number.isSafeInteger(meta.requests) && meta.requests >= 0 ? meta.requests : Number.MAX_SAFE_INTEGER;
    return { day, requests, ...pause };
}

/** True while an auth / payment pause is running. */
export function searchPaused(store: SearchStore, nowMs: number): boolean {
    return globalFor(store.getMeta().search, nowMs).pausedUntilMs !== undefined;
}

/** Parallel requests the service has left today. */
export function globalLeft(store: SearchStore, nowMs: number, limits: SearchLimits): number {
    return Math.max(0, limits.PARALLEL_DAILY_CEILING - globalFor(store.getMeta().search, nowMs).requests);
}

/** Take one Parallel request from today's ceiling, saved before it is made. False = the ceiling is reached (or paused). */
export function takeGlobalRequest(store: SearchStore, nowMs: number, limits: SearchLimits): boolean {
    const g = globalFor(store.getMeta().search, nowMs);
    if (g.pausedUntilMs !== undefined || g.requests >= limits.PARALLEL_DAILY_CEILING) return false;
    store.setMeta({ search: { ...g, requests: g.requests + 1 } });
    return true;
}

/** Switch search off for AUTH_PAUSE_MS after a 401 / 402 / 403, with one operator line (the status only). */
export function pauseForAuth(store: SearchStore, nowMs: number, status: number, log: (line: string) => void): void {
    const g = globalFor(store.getMeta().search, nowMs);
    if (g.pausedUntilMs !== undefined) return; // one line per pause, not one per request in flight
    store.setMeta({ search: { ...g, pausedUntilMs: nowMs + AUTH_PAUSE_MS } });
    log(`[search] Parallel answered ${status}: search is off for an hour. Check PARALLEL_API_KEY and the Parallel account.`);
}

/** Thrown inside countingFetch when no request is left today; the Parallel client reads it as a failed call. */
export class SearchCeilingReached extends Error {
    constructor() {
        super('search ceiling reached');
        this.name = 'SearchCeilingReached';
    }
}

export interface CountingFetch {
    fetch: typeof fetch;
    /** Parallel requests this wrapper let through. */
    readonly made: number;
    /** True once a request was refused for the ceiling. */
    readonly ceilingHit: boolean;
    /** The 401 / 402 / 403 status seen, if any. */
    readonly authStatus: number | null;
}

/**
 * Wrap a fetch so each Parallel call first takes one request from today's ceiling (saved), and a 401 / 402 / 403 answer pauses
 * search. Only the URL's host is looked at; nothing about the body is read or logged.
 */
export function countingFetch(
    base: typeof fetch,
    store: SearchStore,
    now: () => number,
    limits: SearchLimits,
    log: (line: string) => void,
): CountingFetch {
    const out = { made: 0, ceilingHit: false, authStatus: null as number | null };
    const wrapped = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
        if (!takeGlobalRequest(store, now(), limits)) {
            out.ceilingHit = true;
            throw new SearchCeilingReached();
        }
        out.made++;
        const res = await base(input, init);
        if (res.status === 401 || res.status === 402 || res.status === 403) {
            out.authStatus = res.status;
            pauseForAuth(store, now(), res.status, log);
        }
        return res;
    }) as typeof fetch;
    return {
        fetch: wrapped,
        get made() { return out.made; },
        get ceilingHit() { return out.ceilingHit; },
        get authStatus() { return out.authStatus; },
    };
}

export { searchLimits };
