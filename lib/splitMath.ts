/**
 * splitMath.ts — Pure split-bill math helpers (no IO, no side effects).
 *
 * Even-split note: the UI represents an evenly-shared line by issuing each
 * participant a claim of quantity/numParticipants (fractional qty). The share
 * lineTotal/n falls out naturally from qty × unitPrice math — no special mode
 * is needed in this module.
 */

import { roundMoney } from '../constants/Currencies';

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
    /** Value of the unclaimed ITEM quantities only — no tax/service/discount. */
    unclaimedAmount: number;
    /**
     * Everything the organizer covers for the unclaimed items: their item value
     * PLUS their pro-rata slice of tax/service/discount.
     * = round2(unclaimedAmount + extras × (1 − claimedFrac)); 0 when itemsTotal is 0.
     */
    unclaimedTotal: number;
    billTotal: number;
    itemsTotal: number;
    reconciled: boolean;
}

export interface ReconcileResult {
    itemsSum: number;
    computedTotal: number;
    remainder: number;
    reconciled: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

export const RECONCILE_EPSILON = 0.01;

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Round to the bill's minor unit (banker-safe for display). Defaults to GBP's
 * 2dp when no currency is supplied — byte-identical to the old hardcoded
 * round2 for every 2dp currency; only OMR (3dp / baisa) rounds differently.
 */
function round2(n: number, currency: string = 'GBP'): number {
    return roundMoney(n, currency);
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Checks whether the line items reconcile to the stated bill total.
 *
 * - itemsSum   = Σ lineTotal of kind 'item'
 * - computedTotal = itemsSum + Σtax + Σservice − Σdiscount
 * - remainder  = round2(statedTotal − computedTotal)
 *                (positive = bill is higher than items explain,
 *                 negative = items exceed the stated total)
 *
 * Never silently drops money — the caller surfaces `remainder` as an editable
 * "Unreconciled" line so the user can decide what to do with it.
 */
export function reconcileReceipt(
    items: SplitLineItem[],
    statedTotal: number,
    currency: string = 'GBP',
): ReconcileResult {
    const itemsSum = round2(
        items.filter((i) => i.kind === 'item').reduce((s, i) => s + i.lineTotal, 0),
        currency,
    );
    const taxTotal = round2(
        items.filter((i) => i.kind === 'tax').reduce((s, i) => s + i.lineTotal, 0),
        currency,
    );
    const serviceTotal = round2(
        items.filter((i) => i.kind === 'service').reduce((s, i) => s + i.lineTotal, 0),
        currency,
    );
    const discountTotal = round2(
        items.filter((i) => i.kind === 'discount').reduce((s, i) => s + i.lineTotal, 0),
        currency,
    );
    const computedTotal = round2(itemsSum + taxTotal + serviceTotal - discountTotal, currency);
    const remainder = round2(statedTotal - computedTotal, currency);
    const reconciled = Math.abs(remainder) <= RECONCILE_EPSILON;
    return { itemsSum, computedTotal, remainder, reconciled };
}

/**
 * Returns how many units of an item are still unclaimed.
 * Clamps to ≥ 0 (handles over-claiming edge cases gracefully).
 */
export function remainingQtyForItem(item: SplitLineItem, claims: SplitClaim[]): number {
    const claimed = claims
        .filter((c) => c.lineItemId === item.id)
        .reduce((s, c) => s + c.claimedQty, 0);
    return Math.max(0, item.quantity - claimed);
}

/**
 * Computes each participant's share of the bill given their item claims.
 *
 * PRO-RATA BASIS — a participant's share of tax/service/discount is their own
 * claimed item value over the WHOLE receipt's item value (`itemsTotal`), NOT
 * over the value claimed so far. Participants pay as soon as they claim, before
 * anyone else has claimed, so a person's total must never move when someone
 * else claims later. Unclaimed items AND their proportional slice of
 * tax/service/discount stay with the organizer (see `unclaimedTotal`).
 *
 * Algorithm:
 * 1. Compute each participant's itemsSubtotal from their claims on 'item' rows.
 * 2. frac = itemsSubtotal / itemsTotal (guard divide-by-zero → shares = 0);
 *    taxShare / serviceShare / discountShare = that total × frac.
 * 3. Reconciliation: after rounding, assign the leftover minor unit to the
 *    organizer so Σ participantTotals.total lands on `claimedTarget` EXACTLY.
 *
 * INVARIANTS (locked by __tests__/splitMath.test.ts):
 * - Σ participantTotals.total === claimedTarget EXACTLY, where
 *   · every item claimed → claimedTarget = billTotal, so
 *     Σ totals + unclaimedTotal === billTotal EXACTLY (unclaimedTotal is 0, and
 *     the organizer still absorbs any stated-total discrepancy + the residue);
 *   · partially claimed  → claimedTarget = round2(claimedItemsValue +
 *     extras × claimedFrac), and
 *     Σ totals + unclaimedTotal === round2(itemsTotal + tax + service −
 *     discount) EXACTLY — the receipt's COMPUTED total, which equals billTotal
 *     precisely when `reconciled`. A stated-total discrepancy is deliberately
 *     NOT loaded onto whoever happened to claim first;
 *   · nothing claimed    → every total is 0 and unclaimedTotal is that same
 *     computed total.
 * - A participant's own total depends only on their own claims and itemsTotal,
 *   so it never changes when someone else claims. (The organizer's can, since
 *   it carries the rounding residue.)
 */
export function computeSplit(
    items: SplitLineItem[],
    claims: SplitClaim[],
    participants: SplitParticipant[],
    organizerId: string,
    statedTotal?: number,
    currency: string = 'GBP',
): SplitResult {
    // Separate line item kinds
    const itemRows = items.filter((i) => i.kind === 'item');
    const taxTotal = round2(
        items.filter((i) => i.kind === 'tax').reduce((s, i) => s + i.lineTotal, 0),
        currency,
    );
    const serviceTotal = round2(
        items.filter((i) => i.kind === 'service').reduce((s, i) => s + i.lineTotal, 0),
        currency,
    );
    const discountTotal = round2(
        items.filter((i) => i.kind === 'discount').reduce((s, i) => s + i.lineTotal, 0),
        currency,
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
        subtotals.set(p.id, round2(sub, currency));
    }

    // Total of all claimed item value (across all participants)
    let claimedItemsValue = 0;
    for (const [, sub] of subtotals) {
        claimedItemsValue = round2(claimedItemsValue + sub, currency);
    }

    // itemsTotal = Σ item lineTotal (irrespective of claims)
    const itemsTotal = round2(itemRows.reduce((s, i) => s + i.lineTotal, 0), currency);

    // unclaimedAmount = value of unclaimed item quantities (≥ 0)
    const unclaimedAmount = round2(Math.max(0, itemsTotal - claimedItemsValue), currency);

    // extras = the non-item money on the receipt, divided between the claimed
    // and unclaimed halves in proportion to item value. claimedFrac is clamped
    // to 1 so an over-claim can't hand the organizer a negative unclaimedTotal.
    // extrasUnclaimed is the EXACT complement of extrasClaimed rather than a
    // second (1 − claimedFrac) computation: recomputing can double-round a
    // half-minor-unit and invent or lose a penny, breaking the invariant.
    const extras = round2(taxTotal + serviceTotal - discountTotal, currency);
    const claimedFrac = itemsTotal > 0 ? Math.min(1, claimedItemsValue / itemsTotal) : 0;
    const extrasClaimed = round2(extras * claimedFrac, currency);
    const extrasUnclaimed = round2(extras - extrasClaimed, currency);

    // unclaimedTotal = the whole amount the organizer covers for unclaimed
    // items: their item value + their pro-rata slice of tax/service/discount.
    const unclaimedTotal = itemsTotal > 0 ? round2(unclaimedAmount + extrasUnclaimed, currency) : 0;

    // billTotal
    const billTotal =
        statedTotal !== undefined
            ? statedTotal
            : round2(itemsTotal + taxTotal + serviceTotal - discountTotal, currency);

    // Build participant totals with pro-rata shares.
    // Basis is the WHOLE receipt's item value, never claimedItemsValue: a
    // participant pays right after claiming, so their number must not move when
    // someone else claims later.
    const participantTotals: ParticipantTotal[] = participants.map((p) => {
        const itemsSubtotal = subtotals.get(p.id) ?? 0;
        const frac = itemsTotal > 0 ? itemsSubtotal / itemsTotal : 0;
        const taxShare = round2(taxTotal * frac, currency);
        const serviceShare = round2(serviceTotal * frac, currency);
        const discountShare = round2(discountTotal * frac, currency);
        const total = round2(itemsSubtotal + taxShare + serviceShare - discountShare, currency);
        return { participantId: p.id, itemsSubtotal, taxShare, serviceShare, discountShare, total };
    });

    // ── Rounding reconciliation ──────────────────────────────────────────────
    // The claimed side of the receipt is claimedItemsValue plus its pro-rata
    // slice of the extras. Rounding the per-participant shares can leave a
    // residue of one minor unit; assign it to the organizer so Σ totals lands on
    // claimedTarget EXACTLY.
    //
    // · Fully claimed (unclaimedAmount === 0) → claimedTarget is billTotal, so
    //   the organizer also absorbs any stated-total discrepancy, as before.
    // · Partially claimed → claimedTarget covers ONLY the claimed items + their
    //   extras. The rest stays with the organizer as unclaimedTotal, and a
    //   stated-total discrepancy is left unallocated rather than loaded onto
    //   whoever happened to claim first (their total must not depend on others).
    // · Nothing claimed → every total stays 0 and diff is 0.
    const assignedSum = participantTotals.reduce((s, pt) => s + pt.total, 0);
    const claimedTarget =
        claimedItemsValue <= 0
            ? 0
            : unclaimedAmount === 0
              ? billTotal
              : round2(claimedItemsValue + extrasClaimed, currency);
    const diff = claimedItemsValue > 0 ? round2(claimedTarget - assignedSum, currency) : 0;

    if (diff !== 0) {
        const organizerIdx = participantTotals.findIndex(
            (pt) => pt.participantId === organizerId,
        );
        const idx = organizerIdx >= 0 ? organizerIdx : 0;
        if (participantTotals[idx]) {
            participantTotals[idx] = {
                ...participantTotals[idx],
                total: round2(participantTotals[idx].total + diff, currency),
            };
        }
    }

    // reconciled = whether the line items account for the bill total
    const reconciled =
        Math.abs(round2(itemsTotal + taxTotal + serviceTotal - discountTotal, currency) - billTotal) <=
        RECONCILE_EPSILON;

    return {
        participantTotals,
        unclaimedAmount,
        unclaimedTotal,
        billTotal,
        itemsTotal,
        reconciled,
    };
}
