/**
 * _shared/splitMath.ts — Deno port of lib/splitMath.ts.
 *
 * AUTHORITATIVE finalize computation for self-claim split bills. `computeSplit`
 * and `round2` are byte-for-byte logically IDENTICAL to lib/splitMath.ts so that
 * the server's finalize result matches the client's live-share preview EXACTLY
 * for the same inputs. If you change one, change the other.
 *
 * Pure: no IO, no side effects. (Only `computeSplit` + `round2` are needed for
 * finalize, so `reconcileReceipt` / `remainingQtyForItem` from the client copy
 * are intentionally omitted here.)
 */

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export type LineItemKind = 'item' | 'tax' | 'service' | 'discount';

export interface SplitLineItem {
    id: string;
    name: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    kind: LineItemKind;
}

export interface SplitClaim {
    lineItemId: string;
    participantId: string;
    claimedQty: number;
}

export interface SplitParticipant {
    id: string;
    name: string;
}

export interface ParticipantTotal {
    participantId: string;
    itemsSubtotal: number;
    taxShare: number;
    serviceShare: number;
    discountShare: number;
    total: number;
}

export interface SplitResult {
    participantTotals: ParticipantTotal[];
    unclaimedAmount: number;
    billTotal: number;
    itemsTotal: number;
    reconciled: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

export const RECONCILE_EPSILON = 0.01;

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Round to 2 decimal places (banker-safe for display). */
function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Computes each participant's share of the bill given their item claims.
 *
 * Algorithm:
 * 1. Compute each participant's itemsSubtotal from their claims on 'item' rows.
 * 2. Compute their pro-rata share of tax/service/discount based on fraction of
 *    total claimed item value (guard divide-by-zero → shares = 0).
 * 3. Reconciliation: after rounding, assign any leftover penny to the organizer
 *    so that Σ participantTotals.total + unclaimedAmount === billTotal EXACTLY.
 */
export function computeSplit(
    items: SplitLineItem[],
    claims: SplitClaim[],
    participants: SplitParticipant[],
    organizerId: string,
    statedTotal?: number,
): SplitResult {
    // Separate line item kinds
    const itemRows = items.filter((i) => i.kind === 'item');
    const taxTotal = round2(
        items.filter((i) => i.kind === 'tax').reduce((s, i) => s + i.lineTotal, 0),
    );
    const serviceTotal = round2(
        items.filter((i) => i.kind === 'service').reduce((s, i) => s + i.lineTotal, 0),
    );
    const discountTotal = round2(
        items.filter((i) => i.kind === 'discount').reduce((s, i) => s + i.lineTotal, 0),
    );

    // Build a quick lookup map: lineItemId → SplitLineItem (for 'item' rows only)
    const itemMap = new Map<string, SplitLineItem>();
    for (const row of itemRows) {
        itemMap.set(row.id, row);
    }

    // Compute each participant's itemsSubtotal
    const subtotals = new Map<string, number>();
    for (const p of participants) {
        const myClaims = claims.filter((c) => c.participantId === p.id);
        const sub = myClaims.reduce((s, c) => {
            const item = itemMap.get(c.lineItemId);
            if (!item) return s; // claim on a non-item row → skip
            return s + c.claimedQty * item.unitPrice;
        }, 0);
        subtotals.set(p.id, round2(sub));
    }

    // Total of all claimed item value (across all participants)
    let claimedItemsValue = 0;
    for (const [, sub] of subtotals) {
        claimedItemsValue = round2(claimedItemsValue + sub);
    }

    // itemsTotal = Σ item lineTotal (irrespective of claims)
    const itemsTotal = round2(itemRows.reduce((s, i) => s + i.lineTotal, 0));

    // unclaimedAmount = value of unclaimed item quantities (≥ 0)
    const unclaimedAmount = round2(Math.max(0, itemsTotal - claimedItemsValue));

    // billTotal
    const billTotal =
        statedTotal !== undefined
            ? statedTotal
            : round2(itemsTotal + taxTotal + serviceTotal - discountTotal);

    // Build participant totals with pro-rata shares
    const participantTotals: ParticipantTotal[] = participants.map((p) => {
        const itemsSubtotal = subtotals.get(p.id) ?? 0;
        const frac = claimedItemsValue > 0 ? itemsSubtotal / claimedItemsValue : 0;
        const taxShare = round2(taxTotal * frac);
        const serviceShare = round2(serviceTotal * frac);
        const discountShare = round2(discountTotal * frac);
        const total = round2(itemsSubtotal + taxShare + serviceShare - discountShare);
        return { participantId: p.id, itemsSubtotal, taxShare, serviceShare, discountShare, total };
    });

    // ── Rounding reconciliation ──────────────────────────────────────────────
    // When there are claims, the claimed portion of the bill (billTotal −
    // unclaimedAmount) must be distributed across participants exactly. Rounding
    // can leave a residue of ±0.01. Assign the diff to the organizer so:
    //   Σ participantTotals.total + unclaimedAmount === billTotal EXACTLY.
    //
    // Only apply when claimedItemsValue > 0 (i.e. somebody actually claimed
    // something). If no one claimed anything, all participant totals stay 0 and
    // the unclaimedAmount represents the item value only — the caller handles
    // the unclaimed tax/service/discount as part of the unreconciled remainder.
    const assignedSum = participantTotals.reduce((s, pt) => s + pt.total, 0);
    const claimedTarget = claimedItemsValue > 0 ? round2(billTotal - unclaimedAmount) : 0;
    const diff = claimedItemsValue > 0 ? round2(claimedTarget - assignedSum) : 0;

    if (diff !== 0) {
        const organizerIdx = participantTotals.findIndex(
            (pt) => pt.participantId === organizerId,
        );
        const idx = organizerIdx >= 0 ? organizerIdx : 0;
        if (participantTotals[idx]) {
            participantTotals[idx] = {
                ...participantTotals[idx],
                total: round2(participantTotals[idx].total + diff),
            };
        }
    }

    // reconciled = whether the line items account for the bill total
    const reconciled =
        Math.abs(round2(itemsTotal + taxTotal + serviceTotal - discountTotal) - billTotal) <=
        RECONCILE_EPSILON;

    return {
        participantTotals,
        unclaimedAmount,
        billTotal,
        itemsTotal,
        reconciled,
    };
}

export { round2 };
