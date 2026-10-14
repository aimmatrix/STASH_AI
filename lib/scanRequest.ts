// lib/scanRequest.ts
//
// The pure half of the screenshot-scan request contract (gemini-proxy
// `scan_transactions`), kept apart from lib/scanTransactions so screens and tests
// can use it without the pickers, the offline queue and the rest of that module.
//
//   - one uuid v4 request id per logical attempt (per picked image set);
//   - a free account's 200 carries `free_scan: { remaining, cap, replay }`;
//   - 402 = exhausted, 409 free_scan_pending = another scan still holds the last
//     slot (calm retry, not a paywall), 409 scan_request_conflict = the id was
//     reused with different images (mint a new id, retry once).

import { v4 as uuidv4 } from 'uuid';

/**
 * What a free account's scan response says about its allowance afterwards:
 * the server's own count straight after it charged (or refunded) this attempt.
 * `replay` = the same request id was seen before, so nothing was charged again.
 * Absent for Pro and for an older server.
 */
export interface FreeScanInfo {
    remaining: number;
    cap: number;
    replay: boolean;
}

/** Server error strings (gemini-proxy `scan_transactions`) the screen maps to calm copy. */
export const SCAN_PENDING_ERROR = 'free_scan_pending';
export const SCAN_CONFLICT_ERROR = 'scan_request_conflict';
/**
 * 409: these images were already charged under this id, past the server's
 * replay window. Not a conflict (never mint a new id and pay again) and not
 * worth a same-id retry (it answers the same): a plain failure.
 */
export const SCAN_EXPIRED_ERROR = 'scan_request_expired';

export type ScanGateFailure = 'exhausted' | 'pending' | 'conflict';

/**
 * 402 (free scans used) / 409 pending (another scan still holds the last slot)
 * / 409 conflict (request id reused with different images), or null for any
 * other error. Only 'exhausted' means the allowance is gone.
 */
export function classifyScanGateError(err: unknown): ScanGateFailure | null {
    const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
    if (msg === 'PRO_REQUIRED') return 'exhausted';
    if (msg === SCAN_PENDING_ERROR || msg === 'scan_in_progress') return 'pending';
    if (msg === SCAN_CONFLICT_ERROR) return 'conflict';
    return null;
}

/** One uuid v4 per logical scan attempt (per picked image set). A retry of the SAME images reuses it. */
export function mintScanRequestId(): string {
    return uuidv4();
}

function toNonNegInt(v: unknown): number | null {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
}

/** `free_scan` from a response body, or null when absent or malformed. */
export function parseFreeScanInfo(body: unknown): FreeScanInfo | null {
    const raw = body && typeof body === 'object' ? (body as { free_scan?: unknown }).free_scan : null;
    if (!raw || typeof raw !== 'object') return null;
    const f = raw as Record<string, unknown>;
    const remaining = toNonNegInt(f.remaining);
    const cap = toNonNegInt(f.cap);
    if (remaining === null || cap === null) return null;
    return { remaining: Math.min(remaining, cap), cap, replay: f.replay === true };
}

