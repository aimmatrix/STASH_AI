// lib/catchUp/retry.ts
//
// The same retry rules as the expense queue (lib/offlineQueue.ts), restated here
// so the check-in sync does not import that module (it pulls in NetInfo and the
// access layer, which would put native modules on every catch-up code path).
// __tests__/catchUpRetryParity.test.ts fails if either side drifts.

/** Failed attempts before a row is parked (offlineQueue MAX_FLUSH_ATTEMPTS). */
export const MAX_ATTEMPTS = 5;

const BASE_BACKOFF_MS = 30 * 1000;
const MAX_BACKOFF_MS = 30 * 60 * 1000;

/** Backoff for the next attempt: 30s, 1m, 2m, 4m … capped at 30m. */
export function nextRetryDelayMs(attempts: number): number {
    const exponent = Math.max(0, attempts - 1);
    return Math.min(BASE_BACKOFF_MS * 2 ** exponent, MAX_BACKOFF_MS);
}

/**
 * True when the payload itself is what the server rejected, so an identical
 * replay is rejected identically: SQLSTATE 22xxx (data exception), 23xxx
 * (integrity violation), 42703/42P01/42883 (undefined column/table/function).
 * Everything else (network, 5xx, expired JWT, RLS 42501 a refresh may clear) is
 * transient. Note: a missing TABLE is handled before this (sync.ts treats it as
 * "migration not applied yet", which must never park the person's check-in).
 */
export function isPermanentFailure(error: unknown): boolean {
    const code = String((error as { code?: unknown } | null)?.code ?? '');
    if (!code) return false;
    if (code === '42703' || code === '42P01' || code === '42883') return true;
    return /^(22|23)\d{3}$/.test(code);
}
