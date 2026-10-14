// lib/atlasRequest.ts
//
// The pure half of the Atlas free-message request contract (gemini-proxy
// `atlas_chat`), kept apart from lib/gemini_v2 so the screen and tests can use
// it without the rest of that module.
//
// Why: the app stops waiting for an Atlas reply after ~30 s, but the server may
// already have counted one of the free user's daily messages (and produced a
// reply). Tap-to-retry used to send again and count a SECOND message. Now one
// uuid v4 names one logical user message: the screen mints it once, sends it as
// `atlas_request_id`, and reuses it for every retry of that same message. The
// server charges at most once per (user, request id) inside a short window and
// answers a repeat as a "replay" (the model runs again, nothing is charged).
// No id (old builds, Solon voice, Pro) keeps the legacy one-charge-per-call path.

import { v4 as uuidv4 } from 'uuid';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One uuid v4 per logical user message. A tap-to-retry of the SAME message reuses it. */
export function newAtlasRequestId(): string {
    return uuidv4();
}

/** True when `value` is a uuid string the server will accept as `atlas_request_id`. */
export function isAtlasRequestId(value: unknown): value is string {
    return typeof value === 'string' && UUID_RE.test(value.trim());
}

/**
 * Server error strings (gemini-proxy `atlas_chat`, HTTP 409) that mean "this
 * request id cannot be used any more". Neither charged anything:
 *   - expired: the message was already counted under this id, but the replay
 *     window or budget is spent. The id must never be charged again, so the
 *     caller mints a NEW id (a genuinely new attempt) and sends once more.
 *   - conflict: the id was reused with different message text. Same recovery.
 */
export const ATLAS_REQUEST_EXPIRED_ERROR = 'atlas_request_expired';
export const ATLAS_REQUEST_CONFLICT_ERROR = 'atlas_request_conflict';

/** True for the two 409s above (the Error message the proxy mapping throws). */
export function isAtlasRequestIdRejected(err: unknown): boolean {
    const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
    return msg === ATLAS_REQUEST_EXPIRED_ERROR || msg === ATLAS_REQUEST_CONFLICT_ERROR;
}
