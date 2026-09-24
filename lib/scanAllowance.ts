/**
 * Free screenshot-scan allowance for non-Pro users.
 *
 * Every auth user id gets `public.free_scan_cap()` lifetime scans (1 today).
 * The server owns the count (free_action_usage, action 'scan_free_lifetime')
 * and refunds a scan that found nothing; this module only reads it through
 * `get_free_scan_allowance()` and keeps a per-user cache so a cold, offline
 * launch can still decide where "log today" lands.
 *
 * Every AsyncStorage call is wrapped: storage failure means "no cache", never
 * a crash. Before migration 20260923100000 (or after its rollback) the RPC
 * does not exist, and neither does a free scan (the old gemini-proxy answers
 * every free scan with 402): that reads, and is cached, as 0 left. Any other
 * error falls back to the cache, which is trusted for
 * SCAN_ALLOWANCE_CACHE_TTL_MS only (a scan may have been spent on another
 * device), else null.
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

/**
 * The server just refused a free scan as used (402 free_scan_used /
 * PRO_REQUIRED): cache 0 left at once, so no screen offers the scanner again
 * off a stale count while the live re-read is pending or failing.
 */
export async function markScanAllowanceSpent(userId: string): Promise<void> {
    if (!userId) return;
    const cached = await readCachedScanAllowance(userId);
    await writeCache(userId, { remaining: 0, cap: cached?.cap ?? 1, fetchedAt: new Date().toISOString() });
}

/**
 * Read the live allowance and cache it. On any error (network, RPC missing,
 * malformed row) returns the cached value, which may be null. Never throws.
 */
export async function refreshScanAllowance(userId: string): Promise<ScanAllowance | null> {
    if (!userId) return null;
    try {
        const { data, error } = await supabase.rpc('get_free_scan_allowance');
        if (error) {
            const code = (error as { code?: unknown }).code;
            if (typeof code === 'string' && FUNCTION_MISSING_CODES.has(code)) {
                // No allowance function means no free scan on this server.
                const none: ScanAllowance = { remaining: 0, cap: 0, fetchedAt: new Date().toISOString() };
                await writeCache(userId, none);
                return none;
            }
            return readCachedScanAllowance(userId);
        }
        const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;
        const remaining = toCount(row?.remaining);
        const cap = toCount(row?.cap_count);
        if (remaining === null || cap === null) return readCachedScanAllowance(userId);
        const allowance: ScanAllowance = { remaining, cap, fetchedAt: new Date().toISOString() };
        await writeCache(userId, allowance);
        return allowance;
    } catch {
        return readCachedScanAllowance(userId);
    }
}
