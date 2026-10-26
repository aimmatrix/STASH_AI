// lib/access/accessClient.ts
//
// Network + per-account cache for the free-access pilot (14 days). The server RPCs
// are in supabase/migrations/20261023120000_seven_day_access_pilot.sql; the
// rules for what to show are in ./accessPolicy.ts.
//
// Cache rules (ACCESS-MATRIX.md, offline policy):
// - keyed by account id; cleared on sign-out / account switch, so one
//   account's access can never unlock another on the same device (A16);
// - an answer older than ACCESS_CACHE_MAX_AGE_MS is not used at all;
// - the cached server clock is advanced with a monotonic clock, never the
//   device wall clock (accessPolicy.estimateServerNow);
// - an older answer never replaces a newer one in the cache (F5): a read that
//   began before a prepare / start was cached does not write its result.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import { supabase } from '../supabase';
import { ACCESS_CACHE_MAX_AGE_MS, isPendingAccessState, parseAccessState, validGrantHours, type AccessServerState } from './accessPolicy';

const STATE_KEY = (userId: string) => `access:state:v1:${userId}`;
const LEASE_KEY = (userId: string) => `access:lease:v1:${userId}`;
const START_REQUEST_KEY = (userId: string) => `access:start-request:v1:${userId}`;

/** Monotonic milliseconds for this process (performance.now). */
export function monoNow(): number {
    const p = (globalThis as { performance?: { now?: () => number } }).performance;
    return typeof p?.now === 'function' ? p.now() : Date.now();
}

export interface StorefrontHint {
    /** ISO 3166-1 alpha-3 as StoreKit/Play report it (alpha-2 GB is normalised). */
    storefront: string | null;
    /** ISO 4217 of the store's own monthly product price. */
    currency: string | null;
}

export type AccessFetchResult =
    | { ok: true; state: AccessServerState; fetchedAtMono: number; fromCache: false }
    | { ok: true; state: AccessServerState; fetchedAtMono: number; fromCache: true; cachedAt: number }
    | { ok: false; reason: 'not_deployed' | 'offline' | 'error' | 'signed_out' };

type RpcError = { code?: string | null; message?: string | null } | null;

function isMissingFunction(error: RpcError): boolean {
    return !!error && (error.code === '42883' || error.code === 'PGRST202');
}

function isNetworkError(error: unknown): boolean {
    const msg = String((error as { message?: unknown })?.message ?? error ?? '');
    return /network request failed|fetch failed|timed? ?out|offline|Failed to fetch/i.test(msg);
}

export function normaliseStorefront(code: string | null | undefined): string | null {
    if (!code) return null;
    const c = code.trim().toUpperCase();
    if (c === 'GB' || c === 'UK') return 'GBR';
    return /^[A-Z]{2,3}$/.test(c) ? c : null;
}

interface CachedState {
    raw: unknown;
    /** Device wall clock at fetch, only to age the cache out. */
    savedAt: number;
}

/**
 * Bumped each time a prepare / start answer is cached. A plain read remembers the value when it began and
 * does not cache its result if a newer answer was cached meanwhile (context/AccessContext drops the same
 * stale result from memory).
 */
let cacheEpoch = 0;

async function writeCache(userId: string, raw: unknown): Promise<void> {
    try {
        await AsyncStorage.setItem(STATE_KEY(userId), JSON.stringify({ raw, savedAt: Date.now() } satisfies CachedState));
    } catch {
        // A cache write failure only costs an offline answer.
    }
}

/**
 * The last server answer for this account, if it is recent enough. Its clock
 * is advanced by the wall-clock age of the cache (the only clock that survives
 * a restart); a forward clock change can only make it look OLDER, which ages
 * it out sooner — it can never make a grant look longer.
 */
export async function readCachedAccess(userId: string, now = Date.now()): Promise<{ state: AccessServerState; cachedAt: number } | null> {
    try {
        const text = await AsyncStorage.getItem(STATE_KEY(userId));
        if (!text) return null;
        const cached = JSON.parse(text) as CachedState;
        const age = now - cached.savedAt;
        if (!Number.isFinite(age) || age < 0 || age > ACCESS_CACHE_MAX_AGE_MS) return null;
        const state = parseAccessState(cached.raw);
        // A "not decided yet" answer (store country unknown, profile not written)
        // is never a stand-in for the network, whichever build wrote it.
        if (!state || isPendingAccessState(state)) return null;
        return { state: { ...state, serverNow: state.serverNow + age }, cachedAt: cached.savedAt };
    } catch {
        return null;
    }
}

async function callState(fn: 'access_state' | 'prepare_access_offer', hint: StorefrontHint): Promise<{ data: unknown; error: RpcError }> {
    const args = fn === 'access_state'
        ? { p_storefront: hint.storefront, p_currency: hint.currency }
        : {
            p_storefront: hint.storefront,
            p_currency: hint.currency,
            p_platform: Platform.OS,
            p_app_version: appVersion(),
        };
    const res = await supabase.rpc(fn, args);
    return { data: res.data, error: res.error as RpcError };
}

function appVersion(): string | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Constants = require('expo-constants').default as { expoConfig?: { version?: string } };
        return Constants.expoConfig?.version ?? null;
    } catch {
        return null;
    }
}

async function fetchVia(userId: string, fn: 'access_state' | 'prepare_access_offer', hint: StorefrontHint): Promise<AccessFetchResult> {
    const epochAtStart = cacheEpoch;
    try {
        const { data, error } = await callState(fn, hint);
        if (error) {
            if (isMissingFunction(error)) return { ok: false, reason: 'not_deployed' };
            const cached = await readCachedAccess(userId);
            if (cached) return { ok: true, state: cached.state, fetchedAtMono: monoNow(), fromCache: true, cachedAt: cached.cachedAt };
            return { ok: false, reason: isNetworkError(error) ? 'offline' : 'error' };
        }
        const state = parseAccessState(data);
        if (!state) return { ok: false, reason: 'error' };
        // Never cache "storefront_unknown" and its kin (P2): the next read, a few
        // seconds on, has the store country and may well say "eligible".
        if (!isPendingAccessState(state) && cacheEpoch === epochAtStart) {
            await writeCache(userId, data);
            if (fn === 'prepare_access_offer') cacheEpoch += 1;
        }
        return { ok: true, state, fetchedAtMono: monoNow(), fromCache: false };
    } catch (e) {
        const cached = await readCachedAccess(userId);
        if (cached) return { ok: true, state: cached.state, fetchedAtMono: monoNow(), fromCache: true, cachedAt: cached.cachedAt };
        return { ok: false, reason: isNetworkError(e) ? 'offline' : 'error' };
    }
}

/** Read-only state; never joins the cohort. */
export function fetchAccessState(userId: string, hint: StorefrontHint): Promise<AccessFetchResult> {
    return fetchVia(userId, 'access_state', hint);
}

/**
 * The offer is being shown: join the cohort if eligible (and take the price
 * arm). This is the declared assignment point; idempotent on the server.
 */
/**
 * Before sign-up (onboarding's Save screen): is free Pro open for this store
 * country right now, and for how many hours? null = closed, not deployed,
 * offline or unknown, so the screen promises nothing it cannot keep.
 */
export async function fetchSignupAccessHours(hint: StorefrontHint): Promise<number | null> {
    try {
        const res = await supabase.rpc('access_offer_open', { p_storefront: hint.storefront, p_currency: hint.currency });
        if (res.error || !res.data || typeof res.data !== 'object') return null;
        const data = res.data as { open?: unknown; grant_hours?: unknown };
        return data.open === true ? validGrantHours(data.grant_hours) : null;
    } catch {
        return null;
    }
}

export function prepareAccessOffer(userId: string, hint: StorefrontHint): Promise<AccessFetchResult> {
    return fetchVia(userId, 'prepare_access_offer', hint);
}

export type StartStatus =
    | 'started' | 'existing' | 'not_member' | 'starts_paused' | 'has_access' | 'already_used'
    | 'unauthenticated' | 'profile_pending';

export type StartResult =
    | { ok: true; status: 'started' | 'existing'; state: AccessServerState; fetchedAtMono: number }
    | { ok: false; status: StartStatus | 'offline' | 'error' | 'not_deployed'; state: AccessServerState | null };

/**
 * Start the free week. One request id per attempt chain, persisted so a retry
 * after a lost response (or an app restart) is recognisable server-side; the
 * server answers 'existing' with the original grant either way (A02/A05).
 * Nothing is counted down locally until the server says started/existing.
 */
export async function startAccessPeriod(userId: string): Promise<StartResult> {
    let requestId: string | null = null;
    try {
        requestId = await AsyncStorage.getItem(START_REQUEST_KEY(userId));
        if (!requestId) {
            requestId = uuidv4();
            await AsyncStorage.setItem(START_REQUEST_KEY(userId), requestId);
        }
    } catch {
        requestId = requestId ?? uuidv4();
    }
    try {
        const res = await supabase.rpc('start_access_period', { p_client_request_id: requestId });
        const error = res.error as RpcError;
        if (error) {
            if (isMissingFunction(error)) return { ok: false, status: 'not_deployed', state: null };
            return { ok: false, status: isNetworkError(error) ? 'offline' : 'error', state: null };
        }
        const body = (res.data ?? {}) as { status?: string; state?: unknown };
        const state = parseAccessState(body.state);
        if ((body.status === 'started' || body.status === 'existing') && state?.grant) {
            await writeCache(userId, body.state);
            cacheEpoch += 1;
            return { ok: true, status: body.status, state, fetchedAtMono: monoNow() };
        }
        return { ok: false, status: (body.status as StartStatus) ?? 'error', state };
    } catch (e) {
        return { ok: false, status: isNetworkError(e) ? 'offline' : 'error', state: null };
    }
}

// ── Admissions (DECISIONS.md D4) ─────────────────────────────────────────────

export interface AccessAdmission {
    id: string;
    kind: 'offline_lease' | 'scan_review';
    completeBy: number;
    entitledUntil: number | null;
    maxUses: number;
    uses: number;
}

function parseAdmission(raw: unknown): AccessAdmission | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    const completeBy = typeof r.complete_by === 'string' ? Date.parse(r.complete_by) : NaN;
    if (typeof r.id !== 'string' || (r.kind !== 'offline_lease' && r.kind !== 'scan_review') || !Number.isFinite(completeBy)) return null;
    const until = typeof r.entitled_until === 'string' ? Date.parse(r.entitled_until) : NaN;
    return {
        id: r.id,
        kind: r.kind,
        completeBy,
        entitledUntil: Number.isFinite(until) ? until : null,
        maxUses: Number(r.max_uses) || 0,
        uses: Number(r.uses) || 0,
    };
}

export type AdmissionResult =
    | { status: 'issued' | 'reused'; admission: AccessAdmission }
    | { status: 'not_required' | 'not_entitled' | 'rate_limited' | 'not_deployed' | 'offline' | 'error' };

export async function requestAccessAdmission(kind: 'offline_lease' | 'scan_review', rows?: number): Promise<AdmissionResult> {
    try {
        const res = await supabase.rpc('request_access_admission', { p_kind: kind, p_rows: rows ?? null });
        const error = res.error as RpcError;
        if (error) {
            if (isMissingFunction(error)) return { status: 'not_deployed' };
            return { status: isNetworkError(error) ? 'offline' : 'error' };
        }
        const body = (res.data ?? {}) as { status?: string; admission?: unknown };
        if (body.status === 'issued' || body.status === 'reused') {
            const admission = parseAdmission(body.admission);
            if (admission) return { status: body.status, admission };
            return { status: 'error' };
        }
        if (body.status === 'not_required' || body.status === 'not_entitled' || body.status === 'rate_limited') {
            return { status: body.status };
        }
        return { status: 'error' };
    } catch (e) {
        return { status: isNetworkError(e) ? 'offline' : 'error' };
    }
}

/**
 * A scan_review admission for a scan starting now (A19), or null. Bounded wait:
 * the scan never waits more than a few seconds on it; without one, rows saved
 * while access lasts are allowed anyway and later ones are kept on the phone.
 */
export async function requestScanAdmission(timeoutMs = 3000): Promise<string | null> {
    const timeout = new Promise<null>(resolve => setTimeout(() => resolve(null), timeoutMs));
    const res = await Promise.race([requestAccessAdmission('scan_review'), timeout]);
    return res && (res.status === 'issued' || res.status === 'reused') ? res.admission.id : null;
}

/** Keep this account's offline lease on the device (refreshed while entitled and online). */
export async function refreshOfflineLease(userId: string): Promise<AccessAdmission | null> {
    const res = await requestAccessAdmission('offline_lease');
    if (res.status === 'issued' || res.status === 'reused') {
        try { await AsyncStorage.setItem(LEASE_KEY(userId), JSON.stringify(res.admission)); } catch { /* best effort */ }
        return res.admission;
    }
    if (res.status === 'not_required' || res.status === 'not_entitled') {
        try { await AsyncStorage.removeItem(LEASE_KEY(userId)); } catch { /* best effort */ }
    }
    return null;
}

/** The id of this account's offline lease, if it can still be completed. */
export async function currentOfflineLeaseId(userId: string, now = Date.now()): Promise<string | null> {
    const lease = await readOfflineLease(userId);
    return lease && lease.completeBy > now && lease.uses < lease.maxUses ? lease.id : null;
}

export async function readOfflineLease(userId: string): Promise<AccessAdmission | null> {
    try {
        const text = await AsyncStorage.getItem(LEASE_KEY(userId));
        return text ? (JSON.parse(text) as AccessAdmission) : null;
    } catch {
        return null;
    }
}

export { registerAdmittedWrites, isAccessRequiredError, isAllowanceUsedError, type RegisterResult } from './admissionWrites';

/** Forget everything this module stored for an account (sign-out, switch, deletion). */
export async function clearAccessCaches(userId: string): Promise<void> {
    try {
        await AsyncStorage.multiRemove([STATE_KEY(userId), LEASE_KEY(userId), START_REQUEST_KEY(userId)]);
    } catch {
        // best effort
    }
}
