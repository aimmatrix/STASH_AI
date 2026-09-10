/**
 * splitBreakdown.ts — Pure per-person / per-item breakdown helpers.
 *
 * splitMath.ts answers "what does each person OWE"; this module answers
 * "WHICH items did each person take, and who is on each item". No React, no
 * IO, no money math beyond qty × unitPrice (rounded to the bill's minor unit).
 *
 * Even-split note (same convention as splitMath): an evenly-shared line is
 * stored as one fractional claim per participant (quantity / n), so a claimed
 * qty of 0.33 is normal and must render as "×0.33", never as a rounded "×0".
 */

import { roundMoney } from '../constants/Currencies';
import type { SplitClaim, SplitLineItem } from './splitMath';

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface ItemClaimant {
    participantId: string;
    name: string;
    qty: number;
}

export interface ItemClaimants {
    itemId: string;
    /** Ordered by the `participants` argument, never by claim insertion order. */
    claimants: ItemClaimant[];
    claimedQty: number;
    /** max(0, quantity − claimedQty) — clamped so an over-claim reads as 0 left. */
    remainingQty: number;
}

export interface ParticipantLine {
    itemId: string;
    name: string;
    qty: number;
    amount: number;
}

export interface BreakdownParticipant {
    id: string;
    name: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Quantities are counts, not money — always 2dp regardless of currency. */
function roundQty(n: number): number {
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Display string for a claimed quantity, or null when it's exactly 1 (the
 * common case, where "×1" is noise). Trailing zeros are stripped so 0.50
 * reads as "0.5" and 2.00 as "2".
 */
export function formatClaimQty(qty: number): string | null {
    const q = roundQty(qty);
    if (q === 1) return null;
    return String(q);
}

/**
 * The per-person shares of an evenly split quantity, at 2dp, summing to exactly
 * `total`.
 *
 * Handing everyone `round(total / n)` overshoots: 1 ÷ 6 rounds to 0.17 and six
 * of those is 1.02, which both splitbill-create (1e-9) and splitbill-assign
 * (0.005) reject as an over-claim the user has no way to fix. So the first n−1
 * people get the rounded share and the LAST one absorbs whatever is left, which
 * is never more than a cent per head away from it.
 *
 * Returns [] for n <= 0 or total <= 0 — there is nothing to hand out, and the
 * caller must not flip its "Split evenly" switch on.
 */
export function evenShares(total: number, n: number): number[] {
    if (!Number.isFinite(total) || !Number.isFinite(n)) return [];
    if (n <= 0 || total <= 0) return [];
    const head = roundQty(total / n);
    const shares: number[] = [];
    for (let i = 0; i < n - 1; i++) shares.push(head);
    shares.push(roundQty(total - head * (n - 1)));
    return shares;
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Who has each receipt item, and how much of it is still going spare.
 *
 * Only `kind === 'item'` rows get a row back — a claim that points at a tax,
 * service or discount line is data corruption from the caller's perspective and
 * is silently ignored (splitMath does the same), as is a claim naming a
 * participant who isn't on the bill.
 */
export function buildItemClaimants(
    items: SplitLineItem[],
    claims: SplitClaim[],
    participants: BreakdownParticipant[],
): ItemClaimants[] {
    const itemRows = items.filter((i) => i.kind === 'item');
    const itemIds = new Set(itemRows.map((i) => i.id));

    // itemId → participantId → summed qty
    const byItem = new Map<string, Map<string, number>>();
    for (const c of claims) {
        if (!itemIds.has(c.lineItemId)) continue;
        let perParticipant = byItem.get(c.lineItemId);
        if (!perParticipant) {
            perParticipant = new Map<string, number>();
            byItem.set(c.lineItemId, perParticipant);
        }
        perParticipant.set(c.participantId, (perParticipant.get(c.participantId) ?? 0) + c.claimedQty);
    }

    return itemRows.map((item) => {
        const perParticipant = byItem.get(item.id);
        const claimants: ItemClaimant[] = [];
        let claimedQty = 0;
        // Participants order, not claim order, so the chip line is stable
        // between renders and matches the participant list below it.
        for (const p of participants) {
            const raw = perParticipant?.get(p.id);
            if (raw === undefined) continue;
            const qty = roundQty(raw);
            if (qty === 0) continue;
            claimants.push({ participantId: p.id, name: p.name, qty });
            claimedQty += qty;
        }
        claimedQty = roundQty(claimedQty);
        return {
            itemId: item.id,
            claimants,
            claimedQty,
            remainingQty: roundQty(Math.max(0, item.quantity - claimedQty)),
        };
    });
}

/**
 * The item lines one participant picked, in receipt order, with the money each
 * line costs them (qty × unitPrice, rounded to the bill's minor unit).
 *
 * Returns [] for a participant who hasn't picked anything — the caller decides
 * whether that reads as "hasn't picked yet" or "no items assigned".
 */
export function buildParticipantLines(
    items: SplitLineItem[],
    claims: SplitClaim[],
    participantId: string,
    currency: string,
): ParticipantLine[] {
    const mine = claims.filter((c) => c.participantId === participantId);
    if (mine.length === 0) return [];

    const qtyByItem = new Map<string, number>();
    for (const c of mine) {
        qtyByItem.set(c.lineItemId, (qtyByItem.get(c.lineItemId) ?? 0) + c.claimedQty);
    }

    const lines: ParticipantLine[] = [];
    for (const item of items) {
        if (item.kind !== 'item') continue; // claims on tax/service/discount rows are ignored
        const raw = qtyByItem.get(item.id);
        if (raw === undefined) continue;
        const qty = roundQty(raw);
        if (qty === 0) continue;
        lines.push({
            itemId: item.id,
            name: item.name,
            qty,
            amount: roundMoney(qty * item.unitPrice, currency),
        });
    }
    return lines;
}
