/**
 * Free screenshot-scan allowance for non-Pro users.
 *
 * Every durable (non-anonymous) account gets `public.free_scan_cap()` lifetime
 * scans (3 today); an anonymous guest in onboarding gets a 1-scan preview.
 * The server owns the count (free_action_usage, action 'scan_free_lifetime'),
 * charges a scan before the model call and refunds one that found nothing;
 * this module only reads it through `get_free_scan_allowance()` (or takes the
 * count a scan response carried, `applyServerScanAllowance`) and keeps a
 * per-user cache so a cold, offline launch can still decide where "log today"
 * lands. It never counts scans locally and never invents a number: on any
 * error it returns the cache (trusted for SCAN_ALLOWANCE_CACHE_TTL_MS only) or
 * null.
 *
 * Guest carry-forward: the onboarding preview scan runs on an anonymous
 * session whose id is lost when the student signs up. `beginScanHandoff()`
 * (anonymous session) asks the server for an opaque token and keeps it in
 * AsyncStorage (device-level, not per user); `claimPendingScanHandoff()`
 * (durable session) hands it back so the server adds the guest's used count to
 * the new account (never lowering it, capped at the account cap). Both are
 * best-effort and never throw.
 *
 * Every AsyncStorage call is wrapped: storage failure means "no cache", never
 * a crash. Before migration 20260923100000 (or after its rollback) the RPC
 * does not exist, and neither does a free scan (the old gemini-proxy answers
 * every free scan with 402): that reads, and is cached, as 0 left. Any other
 * error falls back to the cache, else null.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

export interface ScanAllowance {
    remaining: number;
    cap: number;
    /** ISO timestamp of the server read this came from. */
    fetchedAt: string;
}

export function scanAllowanceKey(userId: string): string {
    return `scan-allowance:v1:${userId}`;
}

/** A cached count older than this is not trusted. */
export const SCAN_ALLOWANCE_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** PostgREST / Postgres codes for "no such function". */
const FUNCTION_MISSING_CODES = new Set(['PGRST202', '42883']);

async function writeCache(userId: string, allowance: ScanAllowance): Promise<void> {
    try {
        await AsyncStorage.setItem(scanAllowanceKey(userId), JSON.stringify(allowance));
    } catch {
        // cache is an optimisation only
    }
}

function toCount(v: unknown): number | null {
    const n = typeof v === 'string' ? Number(v) : v;
    return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
}

function parseAllowance(value: unknown): ScanAllowance | null {
    if (!value || typeof value !== 'object') return null;
    const v = value as Record<string, unknown>;
    const remaining = toCount(v.remaining);
    const cap = toCount(v.cap);
    if (remaining === null || cap === null || typeof v.fetchedAt !== 'string') return null;
    return { remaining, cap, fetchedAt: v.fetchedAt };
}

export async function readCachedScanAllowance(userId: string, now: number = Date.now()): Promise<ScanAllowance | null> {
    if (!userId) return null;
    try {
        const raw = await AsyncStorage.getItem(scanAllowanceKey(userId));
        const cached = raw ? parseAllowance(JSON.parse(raw)) : null;
        if (!cached) return null;
        const at = Date.parse(cached.fetchedAt);
        if (!Number.isFinite(at) || now - at > SCAN_ALLOWANCE_CACHE_TTL_MS) return null;
        return cached;
    } catch {
        return null;
    }
}

/** The default durable-account cap, used only to label a cached "0 left" when no cap is known. */
const DEFAULT_ACCOUNT_CAP = 3;

/**
 * The server just refused a free scan as used (402 free_scan_used /
 * PRO_REQUIRED): cache 0 left at once, so no screen offers the scanner again
 * off a stale count while the live re-read is pending or failing. Only the 402
 * path uses this: a successful scan caches the server's own count instead
 * (applyServerScanAllowance).
 */
export async function markScanAllowanceSpent(userId: string): Promise<void> {
    if (!userId) return;
    const cached = await readCachedScanAllowance(userId);
    await writeCache(userId, { remaining: 0, cap: cached?.cap ?? DEFAULT_ACCOUNT_CAP, fetchedAt: new Date().toISOString() });
}

/**
 * Cache the count a scan response carried (`free_scan: { remaining, cap }`),
 * which is the server's own number straight after it charged or refunded.
 * Returns the allowance, or null (and caches nothing) when the numbers are not
 * usable.
 */
export async function applyServerScanAllowance(
    userId: string,
    server: { remaining: unknown; cap: unknown },
): Promise<ScanAllowance | null> {
    if (!userId) return null;
    const remaining = toCount(server?.remaining);
    const cap = toCount(server?.cap);
    if (remaining === null || cap === null) return null;
    const allowance: ScanAllowance = { remaining: Math.min(remaining, cap), cap, fetchedAt: new Date().toISOString() };
    await writeCache(userId, allowance);
    return allowance;
}

// ─── Guest hand-off (anonymous preview scan -> the account created next) ─────

/** AsyncStorage key of the pending hand-off. Device-level: the anonymous id is gone by the time it is claimed. */
export const SCAN_HANDOFF_KEY = 'scan-handoff:v1';
/** Longest a single hand-off RPC may take before it is treated as a network failure. */
export const SCAN_HANDOFF_TIMEOUT_MS = 5000;
/** A token that keeps failing for this many attempts is dropped. */
export const SCAN_HANDOFF_MAX_ATTEMPTS = 5;
/** A token older than this is dropped. */
export const SCAN_HANDOFF_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** Outcomes after which the stored token can never help again. */
const TERMINAL_HANDOFF_OUTCOMES = new Set([
    'claimed', 'already_claimed', 'claimed_elsewhere', 'invalid', 'expired', 'not_allowed',
]);

interface StoredHandoff {
    token: string;
    anonUserId: string;
    createdAt: string;
    attempts: number;
}

export interface ScanHandoffClaim {
    outcome: string;
    carried: number | null;
    remaining: number | null;
}

function withTimeout<T>(work: PromiseLike<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('scan handoff timed out')), ms);
        Promise.resolve(work).then(
            (v) => { clearTimeout(timer); resolve(v); },
            (e) => { clearTimeout(timer); reject(e); },
        );
    });
}

async function readHandoff(): Promise<StoredHandoff | null> {
    try {
        const raw = await AsyncStorage.getItem(SCAN_HANDOFF_KEY);
        if (!raw) return null;
        const v = JSON.parse(raw) as Record<string, unknown>;
        if (!v || typeof v.token !== 'string' || !v.token || typeof v.anonUserId !== 'string' || typeof v.createdAt !== 'string') return null;
        const attempts = typeof v.attempts === 'number' && Number.isFinite(v.attempts) ? Math.max(0, Math.floor(v.attempts)) : 0;
        return { token: v.token, anonUserId: v.anonUserId, createdAt: v.createdAt, attempts };
    } catch {
        return null;
    }
}

async function writeHandoff(h: StoredHandoff): Promise<void> {
    try {
        await AsyncStorage.setItem(SCAN_HANDOFF_KEY, JSON.stringify(h));
    } catch {
        // best-effort
    }
}

async function clearHandoff(): Promise<void> {
    try {
        await AsyncStorage.removeItem(SCAN_HANDOFF_KEY);
    } catch {
        // best-effort
    }
}

async function currentSessionUser(): Promise<{ id: string; anonymous: boolean } | null> {
    try {
        const { data } = await supabase.auth.getSession();
        const u = data?.session?.user;
        if (!u?.id) return null;
        return { id: u.id, anonymous: u.is_anonymous === true };
    } catch {
        return null;
    }
}

/**
 * Anonymous session only: ask the server for a hand-off token and keep it so
 * the account the student creates next can claim the preview scan they used.
 * A token already held for this same guest is kept (not re-requested). Returns
 * the token, or null (no anonymous session, offline, RPC missing). Never
 * throws; the RPC is bounded to 5 seconds.
 */
export async function beginScanHandoff(): Promise<string | null> {
    try {
        const me = await currentSessionUser();
        if (!me || !me.anonymous) return null;
        const existing = await readHandoff();
        if (existing && existing.anonUserId === me.id) return existing.token;
        const { data, error } = await withTimeout(supabase.rpc('begin_scan_handoff'), SCAN_HANDOFF_TIMEOUT_MS);
        if (error) return null;
        const token = typeof data === 'string' && data ? data : null;
        if (!token) return null;
        await writeHandoff({ token, anonUserId: me.id, createdAt: new Date().toISOString(), attempts: 0 });
        return token;
    } catch {
        return null;
    }
}

const claimsInFlight = new Map<string, Promise<ScanHandoffClaim | null>>();

async function claimOnce(userId: string): Promise<ScanHandoffClaim | null> {
    const stored = await readHandoff();
    if (!stored) return null;
    const age = Date.now() - Date.parse(stored.createdAt);
    if (stored.attempts >= SCAN_HANDOFF_MAX_ATTEMPTS || !Number.isFinite(age) || age > SCAN_HANDOFF_MAX_AGE_MS) {
        await clearHandoff();
        return null;
    }
    // Only a durable session may claim; the server enforces it too.
    const me = await currentSessionUser();
    if (!me || me.anonymous || me.id !== userId) return null;

    const failed = async (): Promise<null> => {
        const attempts = stored.attempts + 1;
        if (attempts >= SCAN_HANDOFF_MAX_ATTEMPTS) await clearHandoff();
        else await writeHandoff({ ...stored, attempts });
        return null;
    };
    try {
        const { data, error } = await withTimeout(
            supabase.rpc('claim_scan_handoff', { p_token: stored.token }),
            SCAN_HANDOFF_TIMEOUT_MS,
        );
        if (error) return await failed();
        const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;
        const outcome = typeof row?.outcome === 'string' ? row.outcome : '';
        if (!TERMINAL_HANDOFF_OUTCOMES.has(outcome)) return await failed();
        await clearHandoff();
        return { outcome, carried: toCount(row?.carried), remaining: toCount(row?.remaining) };
    } catch {
        return await failed();
    }
}

/**
 * Durable (non-anonymous) session only: hand a stored guest token to the
 * server. Terminal outcomes (claimed, already_claimed, claimed_elsewhere,
 * invalid, expired, not_allowed) delete the token; a network/RPC failure keeps
 * it and counts an attempt (dropped after 5 attempts or 30 days). One claim
 * per user id at a time. Never throws.
 */
export function claimPendingScanHandoff(userId: string): Promise<ScanHandoffClaim | null> {
    if (!userId) return Promise.resolve(null);
    const running = claimsInFlight.get(userId);
    if (running) return running;
    const p = claimOnce(userId)
        .catch(() => null)
        .finally(() => { claimsInFlight.delete(userId); });
    claimsInFlight.set(userId, p);
    return p;
}

// ─── Live read ───────────────────────────────────────────────────────────────

/**
 * Read the live allowance and cache it. `live` is true only when the server
 * answered this call AND no guest hand-off is still waiting to be claimed (a
 * cache fallback or null is never live). A pending guest hand-off is claimed
 * first so the count already includes it; if that claim did not reach a
 * terminal outcome (network, timeout, RPC error: the token is retried up to
 * SCAN_HANDOFF_MAX_ATTEMPTS times) the number can still drop when it finally
 * lands, so it is returned (the scanner may show it) but not as `live`, and
 * the one-time announcement defers. Never throws.
 */
export async function readLiveScanAllowance(userId: string): Promise<{ allowance: ScanAllowance | null; live: boolean }> {
    if (!userId) return { allowance: null, live: false };
    try {
        await claimPendingScanHandoff(userId);
    } catch {
        // best-effort
    }
    // A token still stored after the attempt is unclaimed (terminal outcomes,
    // the attempt cap and the age cap all delete it).
    let handoffPending = false;
    try {
        handoffPending = (await readHandoff()) !== null;
    } catch {
        handoffPending = false;
    }
    try {
        const { data, error } = await supabase.rpc('get_free_scan_allowance');
        if (error) {
            const code = (error as { code?: unknown }).code;
            if (typeof code === 'string' && FUNCTION_MISSING_CODES.has(code)) {
                // No allowance function means no free scan on this server (a
                // hand-off cannot change that).
                const none: ScanAllowance = { remaining: 0, cap: 0, fetchedAt: new Date().toISOString() };
                await writeCache(userId, none);
                return { allowance: none, live: true };
            }
            return { allowance: await readCachedScanAllowance(userId), live: false };
        }
        const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;
        const remaining = toCount(row?.remaining);
        const cap = toCount(row?.cap_count);
        if (remaining === null || cap === null) return { allowance: await readCachedScanAllowance(userId), live: false };
        const allowance: ScanAllowance = { remaining, cap, fetchedAt: new Date().toISOString() };
        await writeCache(userId, allowance);
        return { allowance, live: !handoffPending };
    } catch {
        return { allowance: await readCachedScanAllowance(userId), live: false };
    }
}

/**
 * Read the live allowance and cache it. On any error (network, RPC missing,
 * malformed row) returns the cached value, which may be null. Never throws.
 */
export async function refreshScanAllowance(userId: string): Promise<ScanAllowance | null> {
    return (await readLiveScanAllowance(userId)).allowance;
}
