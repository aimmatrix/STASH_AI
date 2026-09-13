// lib/username.ts
//
// Username validation, availability checking, suggestion generation, and the
// set-username writer. Pure functions live up top; Supabase-backed wrappers
// land below. Server is the source of truth for format, reserved names,
// uniqueness, and cooldown — these client-side helpers are UX polish only.

import { supabase } from './supabase';

export type FormatError = 'too_short' | 'too_long' | 'bad_chars';

export type FormatResult =
    | { ok: true; value: string }
    | { ok: false; reason: FormatError };

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;

// Instagram-style handle: letters, numbers, underscore, period. Length is
// enforced by the explicit guards below so there's one source of truth for
// min/max bounds. Must start and end with a letter, number, or underscore
// (no leading/trailing period) and cannot contain consecutive periods.
const USERNAME_BODY_RE = /^[A-Za-z0-9_][A-Za-z0-9_.]{1,18}[A-Za-z0-9_]$/;
const CONSECUTIVE_DOTS_RE = /\.\./;

export function validateUsernameFormat(input: string): FormatResult {
    const trimmed = input.trim();
    if (trimmed.length < USERNAME_MIN_LENGTH) return { ok: false, reason: 'too_short' };
    if (trimmed.length > USERNAME_MAX_LENGTH) return { ok: false, reason: 'too_long' };
    if (!USERNAME_BODY_RE.test(trimmed) || CONSECUTIVE_DOTS_RE.test(trimmed)) {
        return { ok: false, reason: 'bad_chars' };
    }
    return { ok: true, value: trimmed };
}

function hashToTwoDigits(seed: string): string {
    // Stable, non-cryptographic 8-bit hash → 2-digit decimal.
    let h = 0;
    for (let i = 0; i < seed.length; i++) {
        h = ((h * 31) + seed.charCodeAt(i)) & 0xff;
    }
    return String(h % 100).padStart(2, '0');
}

const VOWEL_SWAP: Record<string, string> = { a: '4', e: '3', i: '1', o: '0' };

/**
 * Generates 3 deterministic suggestion candidates for a desired username.
 * Caller is responsible for calling checkUsernameAvailable on each.
 *
 * Strategy:
 *  1. `<base>_<NN>` where NN is hashed from userId (stable per user).
 *  2. `<base>_<year>` using the current year.
 *  3. Vowel→digit swap (first swappable vowel only). If no swappable vowel,
 *     falls back to `<base>_x`.
 *
 * Each suggestion is truncated to fit the 20-char max.
 */
export function suggestUsernames(desired: string, userId: string): string[] {
    const base = desired.trim().toLowerCase()
        .replace(/[^a-z0-9._]/g, '')
        .replace(/^\.+|\.+$/g, '')
        .replace(/\.{2,}/g, '.')
        .slice(0, 20);

    // If the input has no usable characters, fall back to a deterministic stub
    // so callers never see an invalid (sub-3-char) suggestion. The userId hash
    // gives a unique tail; "user" is the safe stem.
    if (base.length < 3) {
        const tail = hashToTwoDigits(userId);
        const year = new Date().getFullYear();
        return [`user_${tail}`, `user_${year}`, `user${tail}x`];
    }

    const truncatedBase = base.slice(0, 16); // leave room for "_NN" or "_YYYY"

    const s1 = `${truncatedBase}_${hashToTwoDigits(userId)}`;
    const s2 = `${truncatedBase.slice(0, 15)}_${new Date().getFullYear()}`;

    let s3: string;
    let swapped = base;
    let didSwap = false;
    for (let i = 0; i < base.length && !didSwap; i++) {
        const swap = VOWEL_SWAP[base[i]];
        if (swap) {
            swapped = base.slice(0, i) + swap + base.slice(i + 1);
            didSwap = true;
        }
    }
    if (didSwap) {
        s3 = swapped.slice(0, 20);
    } else {
        s3 = `${truncatedBase.slice(0, 18)}_x`;
    }

    return [s1.slice(0, 20), s2.slice(0, 20), s3.slice(0, 20)];
}

// ---------------------------------------------------------------------------
// Reserved-name fast path. Mirrors the username_reserved server table so we
// can short-circuit obvious cases with zero network round-trip. Server stays
// authoritative — if these lists drift, set_username rejects on write.
// ---------------------------------------------------------------------------

const RESERVED_USERNAMES = new Set([
    'admin', 'administrator', 'support', 'help',
    'stash', 'stashai', 'stash_ai', 'system',
    'abuse', 'billing', 'root', 'null',
    'undefined', 'anonymous', 'mod', 'moderator',
    'api', 'www',
]);

export function isReservedUsername(input: string): boolean {
    return RESERVED_USERNAMES.has(input.trim().toLowerCase());
}

// ---------------------------------------------------------------------------
// Supabase RPC wrappers
// ---------------------------------------------------------------------------

export type AvailabilityReason = 'invalid' | 'reserved' | 'taken' | 'unauthenticated' | 'network_error';

const AVAILABILITY_REASONS: readonly AvailabilityReason[] =
    ['invalid', 'reserved', 'taken', 'unauthenticated', 'network_error'] as const;

export type AvailabilityResult =
    | { available: true }
    | { available: false; reason: AvailabilityReason };

// Session-scoped LRU cache. Keyed by lowercased trimmed input. Lets backspace/
// retype and cycling through suggestions resolve instantly without re-hitting
// the RPC. Network errors are intentionally NOT cached (transient).
const AVAILABILITY_CACHE_MAX = 50;
const availabilityCache = new Map<string, AvailabilityResult>();

/** Test-only: drop all cached availability results. */
export function __clearAvailabilityCacheForTests(): void {
    availabilityCache.clear();
}

export function getCachedAvailability(input: string): AvailabilityResult | undefined {
    const key = input.trim().toLowerCase();
    const value = availabilityCache.get(key);
    if (value === undefined) return undefined;
    // Touch — move to most-recently-used.
    availabilityCache.delete(key);
    availabilityCache.set(key, value);
    return value;
}

function cacheAvailability(input: string, value: AvailabilityResult): void {
    const key = input.trim().toLowerCase();
    if (availabilityCache.has(key)) {
        availabilityCache.delete(key);
    } else if (availabilityCache.size >= AVAILABILITY_CACHE_MAX) {
        const oldest = availabilityCache.keys().next().value;
        if (oldest !== undefined) availabilityCache.delete(oldest);
    }
    availabilityCache.set(key, value);
}

export async function checkUsernameAvailable(input: string): Promise<AvailabilityResult> {
    try {
        const { data, error } = await supabase.rpc('check_username_available', { p_username: input });
        if (error || !data) return { available: false, reason: 'network_error' };
        let result: AvailabilityResult;
        if (data.available === true) {
            result = { available: true };
        } else {
            const reason = typeof data.reason === 'string' && (AVAILABILITY_REASONS as readonly string[]).includes(data.reason)
                ? (data.reason as AvailabilityReason)
                : 'network_error';
            result = { available: false, reason };
        }
        if (!(result.available === false && result.reason === 'network_error')) {
            cacheAvailability(input, result);
        }
        return result;
    } catch {
        return { available: false, reason: 'network_error' };
    }
}

export type SetUsernameCode = 'invalid' | 'reserved' | 'taken' | 'cooldown' | 'unauthenticated' | 'network_error';

const SET_USERNAME_CODES: readonly SetUsernameCode[] =
    ['invalid', 'reserved', 'taken', 'cooldown', 'unauthenticated', 'network_error'] as const;

export type SetUsernameResult =
    | { ok: true }
    | {
        ok: false;
        code: SetUsernameCode;
        message?: string;
        retry_after?: string;
    };

export async function setUsername(input: string): Promise<SetUsernameResult> {
    try {
        const { data, error } = await supabase.rpc('set_username', { p_username: input });
        if (error || !data) {
            return { ok: false, code: 'network_error', message: error?.message ?? 'Network error' };
        }
        if (data.ok === true) return { ok: true };
        const code: SetUsernameCode = typeof data.code === 'string' && (SET_USERNAME_CODES as readonly string[]).includes(data.code)
            ? (data.code as SetUsernameCode)
            : 'network_error';
        return {
            ok: false,
            code,
            message: data.message,
            retry_after: data.retry_after,
        };
    } catch (err) {
        return { ok: false, code: 'network_error', message: err instanceof Error ? err.message : 'Network error' };
    }
}
