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
//  - Security run A4 (search limits that stop a person, or a search that always fails, spending Parallel requests without end):
//    a cap on one find's and one lookup's requests and on the service's requests a minute (both in countingFetch), finds in flight
//    per person (beginFind), failed searches given back at most a few times a day (refundFailedSearch), and one operator line at
//    80% of the ceiling (warnNearCeiling). Defaults in features.ts SEARCH_GUARD_DEFAULTS.
//  - Guardrails (so a few accounts cannot use the service's day up for everyone): each person's own Parallel requests a day
//    (PARALLEL_PER_PERSON_DAY, counted with the ceiling and never given back; PARALLEL_PER_NEW_PERSON_DAY in an account's first
//    day, personDayCap), and the last fifth of the ceiling kept for people who have used little today (heldForOthers).
//
// The module takes a small store interface (SearchStore) instead of importing the store, so it can be tested on a plain object
// and the real Store (types.ts) fits it as it is.
//
// SAFE DIRECTION throughout: when a count cannot be read or saved, the search does not run (no fetch). The cost is one "not now"
// line, never an unmetered search.

import { createHash } from 'node:crypto';
import { SEARCH_GUARD_DEFAULTS, featureOn, providerAllowed, searchGuardLimits, searchLimits, type SearchGuardLimits, type SearchLimits } from '../features';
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

/** The service's Parallel use for today (UTC), keeping a pause that is still running, and today's warning day and refunds. */
export function globalFor(meta: SearchMeta | undefined, nowMs: number): SearchMeta {
    const day = utcDay(nowMs);
    const pause = typeof meta?.pausedUntilMs === 'number' && meta.pausedUntilMs > nowMs ? { pausedUntilMs: meta.pausedUntilMs } : {};
    if (!meta || meta.day !== day) return { day, requests: 0, ...pause };
    const requests = typeof meta.requests === 'number' && Number.isSafeInteger(meta.requests) && meta.requests >= 0 ? meta.requests : Number.MAX_SAFE_INTEGER;
    // Kept as they are for the same day (refundsLeft reads them in the safe direction); a new day drops them.
    const warned = meta.warnedDay === day ? { warnedDay: day } : {};
    const refunds = meta.refunds !== undefined ? { refunds: meta.refunds } : {};
    const people = meta.people !== undefined ? { people: meta.people } : {};
    return { day, requests, ...pause, ...warned, ...refunds, ...people };
}

/** True while an auth / payment pause is running. */
export function searchPaused(store: SearchStore, nowMs: number): boolean {
    return globalFor(store.getMeta().search, nowMs).pausedUntilMs !== undefined;
}

/** Parallel requests the service has left today. */
export function globalLeft(store: SearchStore, nowMs: number, limits: SearchLimits): number {
    return Math.max(0, limits.PARALLEL_DAILY_CEILING - globalFor(store.getMeta().search, nowMs).requests);
}

/**
 * Take one Parallel request from today's ceiling, saved before it is made. False = the ceiling is reached (or paused). With `userId`
 * the same save also counts it for that person (personRequests); a count that cannot be read takes nothing.
 */
export function takeGlobalRequest(store: SearchStore, nowMs: number, limits: SearchLimits, userId?: string): boolean {
    const g = globalFor(store.getMeta().search, nowMs);
    if (g.pausedUntilMs !== undefined || g.requests >= limits.PARALLEL_DAILY_CEILING) return false;
    if (userId === undefined) {
        store.setMeta({ search: { ...g, requests: g.requests + 1 } });
        return true;
    }
    const used = personRequests(store, userId, nowMs);
    if (used >= Number.MAX_SAFE_INTEGER) return false;
    store.setMeta({ search: { ...g, requests: g.requests + 1, people: { ...(g.people ?? {}), [requestKey(userId)]: used + 1 } } });
    return true;
}

// ── Guardrails: one person's share of the service's day ──────────────────────────────────────────────────────────────────────────

/** The key a person's Parallel requests are counted under in store meta: a one-way hash of their id, never the id itself. */
export function requestKey(userId: string): string {
    return createHash('sha256').update(`search-requests:${userId}`).digest('hex').slice(0, 16);
}

/**
 * Parallel requests this person's searches have made today (UTC). SAFE DIRECTION: a count that cannot be read (not a whole number, or
 * the record is not an object) reads as all spent, never as zero.
 */
export function personRequests(store: SearchStore, userId: string, nowMs: number): number {
    const people = globalFor(store.getMeta().search, nowMs).people as unknown;
    if (people === undefined) return 0;
    if (!people || typeof people !== 'object' || Array.isArray(people)) return Number.MAX_SAFE_INTEGER;
    const used = (people as Record<string, unknown>)[requestKey(userId)];
    if (used === undefined) return 0;
    return typeof used === 'number' && Number.isSafeInteger(used) && used >= 0 ? used : Number.MAX_SAFE_INTEGER;
}

/** An account is new for this many hours after it joined: it then has PARALLEL_PER_NEW_PERSON_DAY, not PARALLEL_PER_PERSON_DAY. */
export const NEW_ACCOUNT_HOURS = 24;

/**
 * The person's Parallel requests a day: PARALLEL_PER_NEW_PERSON_DAY in the account's first NEW_ACCOUNT_HOURS (never more than
 * PARALLEL_PER_PERSON_DAY), then PARALLEL_PER_PERSON_DAY. SAFE DIRECTION: a person the store does not hold, or a join time that
 * cannot be read, is a new account. A join time ahead of the clock (a simulator's clock moved on) is an old one: only the server
 * writes it, so it is no way round the limit.
 */
export function personDayCap(store: SearchStore, userId: string, nowMs: number, guard: SearchGuardLimits): number {
    const joined = Date.parse(String(store.get(userId)?.profile?.joinedAt ?? ''));
    const age = nowMs - joined;
    const isNew = !Number.isFinite(joined) || (age >= 0 && age < NEW_ACCOUNT_HOURS * 3_600_000);
    return isNew ? Math.min(guard.PARALLEL_PER_NEW_PERSON_DAY, guard.PARALLEL_PER_PERSON_DAY) : guard.PARALLEL_PER_PERSON_DAY;
}

/** Parallel requests the person's searches may still make today (personDayCap). */
export function personRequestsLeft(store: SearchStore, userId: string, nowMs: number, guard: SearchGuardLimits): number {
    return Math.max(0, personDayCap(store, userId, nowMs, guard) - personRequests(store, userId, nowMs));
}

/** The share of PARALLEL_DAILY_CEILING kept back for people who have used little today. */
export const CEILING_RESERVE_SHARE = 0.2;

/**
 * True when this person may not start another search today because only the reserve is left (the last CEILING_RESERVE_SHARE of the
 * ceiling) and they have already used a find's worth of requests. So the people who used the day up cannot also take its end, and a
 * person who has barely searched still can. Nothing is spent or saved here.
 */
export function heldForOthers(store: SearchStore, userId: string, nowMs: number, limits: SearchLimits, guard: SearchGuardLimits): boolean {
    const reserve = Math.floor(limits.PARALLEL_DAILY_CEILING * CEILING_RESERVE_SHARE);
    if (globalLeft(store, nowMs, limits) > reserve) return false;
    const light = Math.max(1, guard.PARALLEL_PER_FIND_MAX, guard.PARALLEL_PER_LOOKUP_MAX);
    return personRequests(store, userId, nowMs) >= light;
}

/** The share of PARALLEL_DAILY_CEILING at which the operator hears about it (security run A4). */
export const CEILING_WARN_SHARE = 0.8;

/**
 * Security run A4: one operator line, once a UTC day, when today's Parallel use reaches 80% of the ceiling. Numbers only: never a
 * query, a person or a key. The day it went out is saved, so a restart does not send it again.
 */
export function warnNearCeiling(store: SearchStore, nowMs: number, limits: SearchLimits, log: (line: string) => void): void {
    const ceiling = limits.PARALLEL_DAILY_CEILING;
    const g = globalFor(store.getMeta().search, nowMs);
    if (!(ceiling > 0) || g.warnedDay === g.day || g.requests < Math.ceil(ceiling * CEILING_WARN_SHARE)) return;
    store.setMeta({ search: { ...g, warnedDay: g.day } });
    log(`[search] Parallel use today has passed 80% of the daily ceiling: ${g.requests} of ${ceiling} requests.`);
}

// ── Security run A4: requests a minute (the whole service), finds in flight (per person), and capped refunds ──────────────────────
// The first two are kept in memory, one window per store: a restart starts them again at zero, which only ever allows what a quiet
// minute would. The refunds are kept in store meta (they must hold across a restart).

const MINUTE_MS = 60_000;
const burstWindows = new WeakMap<object, number[]>();

/** The request times inside the last minute for this store (older ones dropped). */
function burstWindow(store: SearchStore, nowMs: number): number[] {
    // Only times inside (now - 1 minute, now]: a clock that moved (a test's, or a corrected one) never leaves a stale entry behind.
    const w = (burstWindows.get(store) ?? []).filter((t) => t > nowMs - MINUTE_MS && t <= nowMs);
    burstWindows.set(store, w);
    return w;
}

/** Parallel requests the service may still make in the current minute (PARALLEL_PER_MINUTE). */
export function burstRoom(store: SearchStore, nowMs: number, perMinute: number): number {
    return Math.max(0, perMinute - burstWindow(store, nowMs).length);
}

function takeBurst(store: SearchStore, nowMs: number, perMinute: number): boolean {
    const w = burstWindow(store, nowMs);
    if (w.length >= perMinute) return false;
    w.push(nowMs);
    return true;
}

const findsRunning = new WeakMap<object, Map<string, number>>();

/**
 * Start one of the person's finds, or null when `max` of theirs are already running (FINDS_IN_FLIGHT_PER_PERSON). The release it
 * returns must be called when the find ends, however it ends; calling it twice does nothing.
 */
export function beginFind(store: SearchStore, userId: string, max: number): (() => void) | null {
    let running = findsRunning.get(store);
    if (!running) { running = new Map(); findsRunning.set(store, running); }
    const now = running.get(userId) ?? 0;
    if (now >= max) return null;
    running.set(userId, now + 1);
    let released = false;
    return () => {
        if (released) return;
        released = true;
        const left = (running!.get(userId) ?? 1) - 1;
        if (left > 0) running!.set(userId, left); else running!.delete(userId);
    };
}

/** The key a person's refunds are kept under in store meta: a one-way hash of their id, never the id itself. */
export function refundKey(userId: string): string {
    return createHash('sha256').update(`search-refund:${userId}`).digest('hex').slice(0, 16);
}

const REFUND_CAP_OF: Record<PersonSpend, keyof SearchGuardLimits> = {
    finds: 'FIND_REFUNDS_PER_PERSON_DAY',
    priceLookups: 'LOOKUP_REFUNDS_PER_PERSON_DAY',
};

/**
 * Refunds of `kind` the person may still get today (UTC). SAFE DIRECTION: a count that cannot be read (not a whole number, or the
 * record is not an object) reads as none left, never as zero used.
 */
export function refundsLeft(store: SearchStore, userId: string, nowMs: number, kind: PersonSpend, guard: SearchGuardLimits): number {
    const cap = guard[REFUND_CAP_OF[kind]];
    const refunds = globalFor(store.getMeta().search, nowMs).refunds as unknown;
    if (refunds === undefined) return cap;
    if (!refunds || typeof refunds !== 'object' || Array.isArray(refunds)) return 0;
    const entry = (refunds as Record<string, unknown>)[refundKey(userId)];
    if (entry === undefined) return cap;
    if (!entry || typeof entry !== 'object') return 0;
    const used = (entry as Record<string, unknown>)[kind];
    if (used === undefined) return cap;
    return typeof used === 'number' && Number.isSafeInteger(used) && used >= 0 ? Math.max(0, cap - used) : 0;
}

/**
 * Give back one failed search (security run A4, plan gap 6). When no Parallel request was made (`requestsMade` 0) nothing was spent
 * at Parallel, so it is given back as before. Otherwise only while the person has refunds left today (FIND_REFUNDS_PER_PERSON_DAY /
 * LOOKUP_REFUNDS_PER_PERSON_DAY); after that the failed search stays spent, so a search that always fails cannot spend the service's
 * requests without end. The refund's count is saved before the person's count is given back. True = given back.
 * SAFE DIRECTION: a store error means no refund (the search stays spent).
 */
export function refundFailedSearch(
    store: SearchStore, userId: string, day: IsoDay, kind: PersonSpend, requestsMade: number, nowMs: number, guard: SearchGuardLimits,
): boolean {
    try {
        if (!(requestsMade > 0)) {
            refundPerson(store, userId, day, kind, 1);
            return true;
        }
        if (refundsLeft(store, userId, nowMs, kind, guard) <= 0) return false;
        const g = globalFor(store.getMeta().search, nowMs);
        const refunds = { ...(g.refunds ?? {}) };
        const key = refundKey(userId);
        const entry = { ...(refunds[key] ?? {}) };
        entry[kind] = (entry[kind] ?? 0) + 1;
        refunds[key] = entry;
        store.setMeta({ search: { ...g, refunds } });
        refundPerson(store, userId, day, kind, 1);
        return true;
    } catch {
        return false;
    }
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

/**
 * Thrown inside countingFetch when this find or lookup has made all its requests, or the minute's are used (security run A4), or the
 * person's own requests for the day are (guardrails).
 */
export class SearchRequestCapReached extends Error {
    constructor(public which: 'per_search' | 'per_minute' | 'per_person') {
        super(`search ${which} cap reached`);
        this.name = 'SearchRequestCapReached';
    }
}

/** Security run A4 caps a countingFetch enforces. Unset: no cap on this search's own requests, PARALLEL_PER_MINUTE's default. */
export interface CountingCaps {
    /** Parallel requests this one find or lookup may make (PARALLEL_PER_FIND_MAX / PARALLEL_PER_LOOKUP_MAX). */
    maxRequests?: number;
    /** Parallel requests a minute for the whole service (PARALLEL_PER_MINUTE). */
    perMinute?: number;
    /** Whose search this is and their Parallel requests a day (PARALLEL_PER_PERSON_DAY): each request is counted for them too. */
    person?: { userId: string; perDay: number };
}

export interface CountingFetch {
    fetch: typeof fetch;
    /** Parallel requests this wrapper let through. */
    readonly made: number;
    /** True once a request was refused for the ceiling. */
    readonly ceilingHit: boolean;
    /** The 401 / 402 / 403 status seen, if any. */
    readonly authStatus: number | null;
    /** True once a request was refused for this search's own cap or the minute's (security run A4). */
    readonly capHit: boolean;
}

/**
 * Wrap a fetch so each Parallel call first takes one request from today's ceiling (saved), and a 401 / 402 / 403 answer pauses
 * search. Only the URL's host is looked at; nothing about the body is read or logged.
 *
 * Security run A4, checked before the ceiling so a refused request never uses it: this search's own cap (`caps.maxRequests`), the
 * service's requests a minute (`caps.perMinute`, default PARALLEL_PER_MINUTE's) and the person's own requests a day (`caps.person`).
 * Then one operator line at 80% of the ceiling.
 */
export function countingFetch(
    base: typeof fetch,
    store: SearchStore,
    now: () => number,
    limits: SearchLimits,
    log: (line: string) => void,
    caps: CountingCaps = {},
): CountingFetch {
    const out = { made: 0, ceilingHit: false, authStatus: null as number | null, capHit: false };
    const perMinute = caps.perMinute ?? SEARCH_GUARD_DEFAULTS.PARALLEL_PER_MINUTE;
    const wrapped = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
        if (caps.maxRequests !== undefined && out.made >= caps.maxRequests) {
            out.capHit = true;
            throw new SearchRequestCapReached('per_search');
        }
        const at = now();
        if (burstRoom(store, at, perMinute) <= 0) {
            out.capHit = true;
            throw new SearchRequestCapReached('per_minute');
        }
        if (caps.person && personRequests(store, caps.person.userId, at) >= caps.person.perDay) {
            out.capHit = true;
            throw new SearchRequestCapReached('per_person');
        }
        if (!takeGlobalRequest(store, at, limits, caps.person?.userId)) {
            out.ceilingHit = true;
            throw new SearchCeilingReached();
        }
        takeBurst(store, at, perMinute);
        out.made++;
        warnNearCeiling(store, at, limits, log);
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
        get capHit() { return out.capHit; },
    };
}

export { searchGuardLimits, searchLimits };
