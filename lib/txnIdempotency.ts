// lib/txnIdempotency.ts — server-enforced idempotency for transactions inserts.
//
// The live table already has everything needed:
//   UNIQUE INDEX idx_transactions_user_external_id ON transactions (user_id, external_id)
//       WHERE external_id IS NOT NULL              -- verified on prod 2026-08-23
// and both money triggers (update_balance_on_transaction, points_on_…) are
// AFTER INSERT — a conflicting insert aborts the whole row, so a duplicate
// can never move the wallet twice. No migration, no RPC change.
//
// Contract for every manual/app-originated transactions insert:
//   1. Mint ONE id per logical operation (per button-press attempt, per queued
//      txn) with mintTxnExternalId(), BEFORE the first network attempt.
//   2. Send it as `external_id` on every attempt of that operation — including
//      the offline-queue fallback for the same operation.
//   3. Treat isDuplicateTxnInsertError(error) as SUCCESS-ALREADY-DONE: the row
//      exists from a prior attempt whose response was lost. Do not re-run
//      follow-up balance RPCs on this path — the attempt that actually
//      inserted owns them.
//
// Namespacing: bank-sync rows use provider ids, split-bill uses `split:…`
// (supabase/functions/_shared/splitLedger.ts). App-minted ids use `local:` so
// they can never collide with either.

import { v4 as uuidv4 } from 'uuid';

export const TXN_EXTERNAL_ID_PREFIX = 'local:';

/** The partial unique index behind the guarantee (name matched in errors). */
export const TXN_DEDUP_INDEX = 'idx_transactions_user_external_id';

/** Mint the idempotency key for one logical insert operation. */
export function mintTxnExternalId(): string {
    return `${TXN_EXTERNAL_ID_PREFIX}${uuidv4()}`;
}

/**
 * The external_id for a queued offline txn — derived from its localId so an
 * online attempt and its offline-fallback enqueue share ONE key: if the online
 * insert actually landed (response lost) the flush's insert hits the unique
 * index instead of duplicating. Pass a localId that is (or embeds) a UUID.
 */
export function txnExternalIdForLocalId(localId: string): string {
    return localId.startsWith(TXN_EXTERNAL_ID_PREFIX)
        ? localId
        : `${TXN_EXTERNAL_ID_PREFIX}${localId}`;
}

/**
 * True when an insert failed ONLY because this operation already succeeded —
 * Postgres unique violation (23505) on the transactions dedup index. PostgREST
 * surfaces the constraint name in `message` ("duplicate key value violates
 * unique constraint …") and sometimes in `details`; match either, and accept a
 * bare 23505 as a fallback ONLY when the caller confirms it sent an
 * external_id (transactions has no other client-reachable unique constraint
 * besides the pkey, which clients never supply).
 */
export function isDuplicateTxnInsertError(
    error: { code?: string | null; message?: string | null; details?: string | null } | null | undefined,
    opts?: { sentExternalId?: boolean },
): boolean {
    if (!error || error.code !== '23505') return false;
    const text = `${error.message ?? ''} ${error.details ?? ''}`;
    if (text.includes(TXN_DEDUP_INDEX)) return true;
    return opts?.sentExternalId === true;
}
