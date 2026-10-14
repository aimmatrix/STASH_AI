// ============================================================================
// Atlas free-message request helpers (Atlas reliability R9, 2026-10-14).
// ============================================================================
// No Deno globals and no remote imports, so jest can import it too.
//
// One `atlas_request_id` (uuid) names one logical user message. The app stops
// waiting at ~30 s, but the server may already have counted a free message; a
// tap-to-retry of the SAME message reuses the id and is a "replay" (the model
// runs again, nothing is charged). A different message under the same id is a
// conflict. The SQL side is consume_atlas_message_request /
// refund_atlas_message_request
// (migration 20261014210000_atlas_request_idempotency.sql).
// ============================================================================

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The request id if `payload.atlas_request_id` is a uuid string, else null (legacy path). */
export function parseAtlasRequestId(payload: unknown): string | null {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    const id = (payload as { atlas_request_id?: unknown }).atlas_request_id;
    if (typeof id !== 'string') return null;
    const trimmed = id.trim();
    return UUID_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}

/**
 * sha256 hex of the user's message text (whitespace-collapsed and trimmed, so a
 * retry that differs only in spacing is still the same message). A different
 * message under the same id hashes differently and is a conflict.
 */
export async function hashAtlasMessage(userMessage: unknown): Promise<string> {
    const text = typeof userMessage === 'string' ? userMessage.replace(/\s+/g, ' ').trim() : '';
    const bytes = new TextEncoder().encode(`atlas-msg:v1\n${text}`);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export type AtlasOutcomeHttp =
    /** A counted turn, or an unmetered one (Pro / no profile): the quota row is read as before. */
    | { kind: 'charged' }
    /** Same id + same message already counted: nothing charged, nothing to refund. */
    | { kind: 'replay' }
    /** The free messages are used up: the caller answers the existing 429 atlas_quota_exceeded. */
    | { kind: 'exhausted' }
    | { kind: 'reject'; status: number; body: Record<string, unknown> };

/** consume_atlas_message_request outcome → what the gate does. Unknown outcomes fail closed (503). */
export function atlasOutcomeToHttp(outcome: unknown): AtlasOutcomeHttp {
    switch (outcome) {
        case 'charged':
        case 'unmetered':
            return { kind: 'charged' };
        case 'replay':
            return { kind: 'replay' };
        case 'exhausted':
            return { kind: 'exhausted' };
        case 'conflict':
            return { kind: 'reject', status: 409, body: { error: 'atlas_request_conflict' } };
        // Counted under this id, past the replay window or budget: never charged
        // again. The app mints a new id (a new attempt) and sends once more.
        case 'expired':
            return { kind: 'reject', status: 409, body: { error: 'atlas_request_expired' } };
        default:
            return {
                kind: 'reject',
                status: 503,
                body: { error: 'quota_check_unavailable', reason: 'Unable to verify Atlas message quota' },
            };
    }
}

/**
 * True when an RPC error means the function is not in the database yet
 * (PostgREST PGRST202 / Postgres 42883 / "Could not find the function"): the
 * proxy then falls back to the legacy consume instead of failing every free
 * user's chat while the migration is still to be applied.
 */
export function isMissingRpcError(error: { code?: unknown; message?: unknown } | null | undefined): boolean {
    if (!error) return false;
    const code = typeof error.code === 'string' ? error.code : '';
    const message = typeof error.message === 'string' ? error.message : '';
    return code === 'PGRST202' || code === '42883' || /could not find the function/i.test(message);
}
