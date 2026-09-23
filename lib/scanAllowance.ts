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
 * a crash. Before migration 20260923100000 the RPC does not exist; that is
 * treated like any other error (cache, else null).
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

export async function readCachedScanAllowance(userId: string): Promise<ScanAllowance | null> {
    if (!userId) return null;
    try {
        const raw = await AsyncStorage.getItem(scanAllowanceKey(userId));
        return raw ? parseAllowance(JSON.parse(raw)) : null;
    } catch {
        return null;
    }
}

/**
 * Read the live allowance and cache it. On any error (network, RPC missing,
 * malformed row) returns the cached value, which may be null. Never throws.
 */
export async function refreshScanAllowance(userId: string): Promise<ScanAllowance | null> {
    if (!userId) return null;
    try {
        const { data, error } = await supabase.rpc('get_free_scan_allowance');
        if (error) return readCachedScanAllowance(userId);
        const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;
        const remaining = toCount(row?.remaining);
        const cap = toCount(row?.cap_count);
        if (remaining === null || cap === null) return readCachedScanAllowance(userId);
        const allowance: ScanAllowance = { remaining, cap, fetchedAt: new Date().toISOString() };
        try {
            await AsyncStorage.setItem(scanAllowanceKey(userId), JSON.stringify(allowance));
        } catch {
            // cache is an optimisation only
        }
        return allowance;
    } catch {
        return readCachedScanAllowance(userId);
    }
}
