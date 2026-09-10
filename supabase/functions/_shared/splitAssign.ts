/**
 * _shared/splitAssign.ts — pure validation + merge for splitbill-assign.
 *
 * The ORGANISER re-assigns receipt items to participants after the bill exists.
 * This module decides WHICH claim rows the bill should end up with; it never
 * touches money, IO or the database. `splitbill-assign/index.ts` does the reads,
 * the writes and the owed recomputation (via _shared/splitMath.ts).
 *
 * DEPENDENCY-FREE ON PURPOSE: no imports at all (not even type-only ones), so
 * jest can load it straight from the RN test suite without a Deno runtime.
 *
 * Rules encoded here (the edge function owns auth / bill-state rules):
 *   * A claim may only reference one of THIS bill's kind='item' rows (400).
 *   * A claim may only reference one of THIS bill's participants (400).
 *   * claimedQty must be a finite number (400) and may not exceed the line's own
 *     quantity (400). qty <= 0 is DROPPED silently — that is how the organiser
 *     expresses "unassign".
 *   * Duplicate (item, participant) pairs are merged by SUMMING their qty.
 *   * Participants already marked 'paid' are FROZEN: incoming claims for them are
 *     ignored and their existing claims are carried forward untouched.
 *   * Per item, the merged total (incoming for unpaid + existing for paid) may not
 *     exceed the line's quantity (409, message written to be shown verbatim).
 */

// ─────────────────────────────────────────────────────────────────────────────
// Types (declared locally — this module imports nothing)
// ─────────────────────────────────────────────────────────────────────────────

export interface AssignLineItem {
    id: string;
    name: string;
    quantity: number;
    /** 'item' | 'tax' | 'service' | 'discount' — only 'item' rows are claimable. */
    kind: string;
}

export interface AssignParticipant {
    id: string;
    /** 'pending' | 'accepted' | 'declined' | 'paid' — only 'paid' is special here. */
    status: string;
}

export interface AssignClaim {
    lineItemId: string;
    participantId: string;
    claimedQty: number;
}

export interface AssignError {
    status: 400 | 409;
    message: string;
}

export interface AssignResult {
    /**
     * The FULL claim set the bill should end up with: the merged incoming claims
     * for every non-paid participant, followed by the untouched carried-forward
     * claims of every paid participant. The caller inserts only the non-paid ones
     * (the paid rows are never deleted, so they must not be re-inserted).
     */
    claims: AssignClaim[];
    error?: AssignError;
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants / helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Float noise on NUMERIC columns: 3 - 2 can land on 0.9999999999. */
const QTY_EPSILON = 1e-9;
/** Per-item over-claim tolerance, as specified for the organiser re-assign path. */
export const OVERCLAIM_EPSILON = 0.005;
/** Two reads of the SAME numeric row must agree this closely to be "unchanged". */
const SNAPSHOT_EPSILON = 1e-6;

/** Prints 2 as "2" and 1.5 as "1.5" — never "2.00" — for the 409 message. */
function fmtQty(n: number): string {
    return String(Number(n.toFixed(3)));
}

/**
 * The 409 wording for a line that has been claimed past its own quantity.
 * Exported so the edge function's POST-INSERT re-check (the delete+insert is not
 * one transaction, so a self-claim can land in the middle) says exactly what the
 * pre-flight validator here would have said.
 */
export function overClaimMessage(itemName: string, availableQty: number): string {
    return availableQty <= QTY_EPSILON
        ? `"${itemName}" is already fully claimed by someone who has paid`
        : `Only ${fmtQty(availableQty)} of "${itemName}" can be assigned`;
}

function err(status: 400 | 409, message: string): AssignResult {
    return { claims: [], error: { status, message } };
}

// ─────────────────────────────────────────────────────────────────────────────
// claimsSnapshotMatches
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Optimistic-concurrency check: does the bill still hold the claim set the
 * organiser was editing?
 *
 * `expected` is the NON-FROZEN snapshot the client loaded before it started
 * editing; `existing` is the same slice as the server reads it now. The compare
 * is order-insensitive (row order is a Postgres detail) and tolerant to 1e-6 on
 * the qty (NUMERIC round-trips). An OMITTED `expected` means an older client
 * that cannot send one — the check is skipped rather than failing every save.
 *
 * Rows with a non-finite or non-positive qty are ignored on both sides: they are
 * never stored, so their presence in a payload must not decide the comparison.
 */
export function claimsSnapshotMatches(
    existing: AssignClaim[],
    expected: AssignClaim[] | null | undefined,
): boolean {
    if (expected === undefined || expected === null) return true;
    if (!Array.isArray(expected)) return false;

    const canon = (rows: unknown[]): { key: string; qty: number }[] =>
        (rows ?? [])
            .map((raw) => {
                const c = raw as { lineItemId?: unknown; participantId?: unknown; claimedQty?: unknown };
                if (!c || typeof c.lineItemId !== 'string' || typeof c.participantId !== 'string') return null;
                const qty = Number(c.claimedQty);
                if (!Number.isFinite(qty) || qty <= 0) return null;
                return { key: `${c.lineItemId} ${c.participantId}`, qty };
            })
            .filter((r): r is { key: string; qty: number } => r !== null)
            .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

    const mine = canon(existing ?? []);
    const theirs = canon(expected);
    if (mine.length !== theirs.length) return false;
    for (let i = 0; i < mine.length; i++) {
        if (mine[i].key !== theirs[i].key) return false;
        if (Math.abs(mine[i].qty - theirs[i].qty) > SNAPSHOT_EPSILON) return false;
    }
    return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// buildAssignedClaims
// ─────────────────────────────────────────────────────────────────────────────

export function buildAssignedClaims(
    items: AssignLineItem[],
    participants: AssignParticipant[],
    existingClaims: AssignClaim[],
    incomingClaims: unknown,
): AssignResult {
    if (!Array.isArray(incomingClaims)) {
        return err(400, 'claims must be an array');
    }

    // Every line item on the bill, so a tax/service/discount row can be rejected
    // with a different message than an id that is not on this bill at all.
    const itemById = new Map<string, AssignLineItem>();
    for (const li of items ?? []) {
        if (li && typeof li.id === 'string') itemById.set(li.id, li);
    }

    const participantById = new Map<string, AssignParticipant>();
    for (const p of participants ?? []) {
        if (p && typeof p.id === 'string') participantById.set(p.id, p);
    }
    const isPaid = (participantId: string): boolean =>
        participantById.get(participantId)?.status === 'paid';

    // 1) Carry forward the frozen rows. A paid participant's picks are money that
    //    has already changed hands — the organiser cannot move them.
    const carriedForward: AssignClaim[] = [];
    // Quantity per item that is locked by paid participants.
    const lockedByItem = new Map<string, number>();
    for (const c of existingClaims ?? []) {
        if (!c || !isPaid(c.participantId)) continue;
        // A paid row can only be carried forward if its item still exists.
        if (!itemById.has(c.lineItemId)) continue;
        const qty = Number(c.claimedQty);
        if (!Number.isFinite(qty) || qty <= 0) continue;
        carriedForward.push({
            lineItemId: c.lineItemId,
            participantId: c.participantId,
            claimedQty: qty,
        });
        lockedByItem.set(c.lineItemId, (lockedByItem.get(c.lineItemId) ?? 0) + qty);
    }

    // 2) Validate + merge the incoming set (non-paid participants only).
    //    Insertion order is preserved so the caller writes a deterministic set.
    const mergedKeys: string[] = [];
    const merged = new Map<string, AssignClaim>();

    for (const raw of incomingClaims as unknown[]) {
        if (!raw || typeof raw !== 'object') {
            return err(400, 'Each claim must be an object');
        }
        const lineItemId = (raw as { lineItemId?: unknown }).lineItemId;
        const participantId = (raw as { participantId?: unknown }).participantId;
        const claimedQtyRaw = (raw as { claimedQty?: unknown }).claimedQty;

        if (typeof lineItemId !== 'string' || !lineItemId) {
            return err(400, 'Each claim must reference a lineItemId');
        }
        if (typeof participantId !== 'string' || !participantId) {
            return err(400, 'Each claim must reference a participantId');
        }
        if (typeof claimedQtyRaw !== 'number' || !Number.isFinite(claimedQtyRaw)) {
            return err(400, 'claimedQty must be a finite number');
        }

        const item = itemById.get(lineItemId);
        if (!item) {
            return err(400, `Claim references an item not on this bill: ${lineItemId}`);
        }
        if (item.kind !== 'item') {
            return err(400, 'Only "item" rows can be assigned (not tax/service/discount)');
        }
        if (!participantById.has(participantId)) {
            return err(400, `Claim references someone who is not on this bill: ${participantId}`);
        }
        if (claimedQtyRaw > Number(item.quantity) + QTY_EPSILON) {
            return err(
                400,
                `Cannot assign ${fmtQty(claimedQtyRaw)} of "${item.name}" — the receipt only has ${fmtQty(Number(item.quantity))}`,
            );
        }

        // A paid participant is frozen — silently ignore anything aimed at them.
        if (isPaid(participantId)) continue;
        // qty <= 0 is how "unassign" is expressed; drop it rather than storing a 0.
        if (claimedQtyRaw <= 0) continue;

        const key = `${lineItemId} ${participantId}`;
        const existing = merged.get(key);
        if (existing) {
            existing.claimedQty += claimedQtyRaw;
        } else {
            merged.set(key, { lineItemId, participantId, claimedQty: claimedQtyRaw });
            mergedKeys.push(key);
        }
    }

    const assigned: AssignClaim[] = mergedKeys.map((k) => merged.get(k) as AssignClaim);

    // 3) Per-item ceiling across the WHOLE merged set (incoming + frozen).
    const totalByItem = new Map<string, number>();
    for (const c of assigned) {
        totalByItem.set(c.lineItemId, (totalByItem.get(c.lineItemId) ?? 0) + c.claimedQty);
    }
    for (const [itemId, lockedQty] of lockedByItem) {
        totalByItem.set(itemId, (totalByItem.get(itemId) ?? 0) + lockedQty);
    }
    // Deterministic error: report the FIRST over-claimed item in receipt order.
    for (const item of items ?? []) {
        if (!item || item.kind !== 'item') continue;
        const total = totalByItem.get(item.id) ?? 0;
        const quantity = Number(item.quantity);
        if (total > quantity + OVERCLAIM_EPSILON) {
            // What the organiser may still hand out: the line's quantity minus
            // whatever paid participants have already locked.
            const available = Math.max(0, quantity - (lockedByItem.get(item.id) ?? 0));
            return err(409, overClaimMessage(item.name, available));
        }
    }

    return { claims: [...assigned, ...carriedForward] };
}
