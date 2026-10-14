// ============================================================================
// Free transaction-scan request helpers (three free scans, 2026-10-14).
// ============================================================================
// No Deno globals and no remote imports, so jest can import it too.
//
// One `scan_request_id` (uuid) names one logical scan attempt. A retry of the
// SAME images reuses it and is a "replay" (never charged twice); a different
// image set under the same id is a conflict. The SQL side is
// consume_free_scan_request / settle_free_scan_request / refund_free_scan_request
// (migration 20261014160000_three_free_transaction_scans.sql).
// ============================================================================

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The request id if `payload.scan_request_id` is a uuid string, else null (legacy path). */
export function parseScanRequestId(payload: unknown): string | null {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    const id = (payload as { scan_request_id?: unknown }).scan_request_id;
    if (typeof id !== 'string') return null;
    const trimmed = id.trim();
    return UUID_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}

async function sha256Hex(text: string): Promise<string> {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * sha256 hex over the validated images (mime + base64 data, in order). Each
 * image is hashed on its own and the digests are hashed together, so a
 * boundary between two images can never be confused with image content and
 * no multi-megabyte string is ever concatenated.
 */
export async function hashScanImages(
    imageParts: { inlineData: { mimeType: string; data: string } }[],
): Promise<string> {
    const parts: string[] = [];
    for (const p of imageParts) {
        parts.push(await sha256Hex(`${p.inlineData.mimeType}\n${p.inlineData.data}`));
    }
    return sha256Hex(`scan-images:v1\n${parts.length}\n${parts.join('\n')}`);
}

export type ScanOutcomeHttp =
    | { kind: 'charged' }
    | { kind: 'replay' }
    | { kind: 'reject'; status: number; body: Record<string, unknown> };

/** consume_free_scan_request outcome → what the gate does. Unknown outcomes fail closed (503). */
export function scanOutcomeToHttp(outcome: unknown): ScanOutcomeHttp {
    switch (outcome) {
        case 'charged':
            return { kind: 'charged' };
        case 'replay':
            return { kind: 'replay' };
        case 'exhausted':
        case 'denied':
            return { kind: 'reject', status: 402, body: { error: 'free_scan_used', code: 'pro_required' } };
        case 'pending':
            return { kind: 'reject', status: 409, body: { error: 'free_scan_pending', code: 'scan_in_progress' } };
        case 'conflict':
            return { kind: 'reject', status: 409, body: { error: 'scan_request_conflict' } };
        // The same images were already charged under this id, past the replay
        // window: never charged again, and not a conflict (the app would mint a
        // new id and pay for them twice). The app shows a plain failure.
        case 'expired':
            return { kind: 'reject', status: 409, body: { error: 'scan_request_expired' } };
        default:
            return { kind: 'reject', status: 503, body: { error: 'quota_check_unavailable' } };
    }
}

export type FreeScanReport = { remaining: number; cap: number; replay: boolean };

/**
 * The `free_scan` field of a free user's 200. `used` is the ledger count the
 * consume call returned; a scan refunded in this same request gives its slot
 * back. Never negative, never above the cap.
 */
export function buildFreeScanReport(
    row: { used_count?: unknown; cap_count?: unknown },
    refundedThisRequest: boolean,
    replay: boolean,
): FreeScanReport {
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    const cap = Math.max(0, num(row.cap_count));
    const used = Math.max(0, num(row.used_count)) - (refundedThisRequest ? 1 : 0);
    return { remaining: Math.min(cap, Math.max(0, cap - Math.max(0, used))), cap, replay };
}
