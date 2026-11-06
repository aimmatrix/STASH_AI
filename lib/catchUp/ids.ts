// lib/catchUp/ids.ts
//
// Idempotency keys for check-in facts. Same idea as lib/txnIdempotency.ts: mint
// ONE id per logical operation (per sheet attempt), BEFORE the first write, and
// reuse it for every retry, the offline replay and a second device.
//
// Namespaced `catchup:` so it can never be mistaken for a transaction's
// `local:` external_id: the two id spaces are linked (linked_operation_id), not shared.

import { v4 as uuidv4 } from 'uuid';

export const CATCHUP_OPERATION_ID_PREFIX = 'catchup:';

export function mintCatchUpOperationId(): string {
    return `${CATCHUP_OPERATION_ID_PREFIX}${uuidv4()}`;
}

/** The server's CHECK is 8..80 characters; match it so a bad id is refused before it is queued. */
export function isValidCatchUpOperationId(id: unknown): id is string {
    return typeof id === 'string' && id.length >= 8 && id.length <= 80;
}
