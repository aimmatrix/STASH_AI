/**
 * Unit tests for lib/splitBreakdown.ts
 *
 * Covers:
 *  1. buildItemClaimants — claimant names + qty per item, participants order
 *  2. buildItemClaimants — qty summed when one participant claims twice
 *  3. buildItemClaimants — remaining/claimed on a partially claimed item
 *  4. buildItemClaimants — remaining clamps at 0 on an over-claim
 *  5. buildItemClaimants — nobody claimed → [] claimants, remaining = quantity
 *  6. buildItemClaimants — tax/service/discount rows produce no row at all
 *  7. buildItemClaimants — claim on a tax row is ignored (doesn't leak onto items)
 *  8. buildItemClaimants — claim by an unknown participant is dropped
 *  9. buildItemClaimants — fractional even-split qty (0.33) survives
 * 10. buildParticipantLines — amounts = qty × unitPrice, receipt order preserved
 * 11. buildParticipantLines — participant with no claims → []
 * 12. buildParticipantLines — claims on a tax row ignored
 * 13. buildParticipantLines — fractional even-split qty 0.33
 * 14. buildParticipantLines — OMR (3dp) rounding vs GBP (2dp)
 * 15. formatClaimQty — 1 hidden, integers/fractions rendered
 * 16. evenShares — shares sum to the total EXACTLY (the over-claim 409 fix)
 */

import {
    buildItemClaimants,
    buildParticipantLines,
    evenShares,
    formatClaimQty,
} from '../lib/splitBreakdown';
import type { SplitClaim, SplitLineItem } from '../lib/splitMath';

// ─────────────────────────────────────────────────────────────────────────────
// Fixtures
// ─────────────────────────────────────────────────────────────────────────────

const item = (
    id: string,
    name: string,
    quantity: number,
    unitPrice: number,
    kind: SplitLineItem['kind'] = 'item',
): SplitLineItem => ({
    id,
    name,
    quantity,
    unitPrice,
    lineTotal: Math.round(quantity * unitPrice * 100) / 100,
    kind,
});

const claim = (lineItemId: string, participantId: string, claimedQty: number): SplitClaim => ({
    lineItemId,
    participantId,
    claimedQty,
});

const PARTICIPANTS = [
    { id: 'p1', name: 'Alex' },
    { id: 'p2', name: 'Sam' },
    { id: 'p3', name: 'Jo' },
];

// ─────────────────────────────────────────────────────────────────────────────
// buildItemClaimants
// ─────────────────────────────────────────────────────────────────────────────

describe('buildItemClaimants', () => {
    it('lists claimants with names and qty, in participants order', () => {
        const items = [item('i1', 'Wings', 3, 4)];
        // Deliberately out of participants order — output must not follow it.
        const claims = [claim('i1', 'p2', 1), claim('i1', 'p1', 2)];
        const [row] = buildItemClaimants(items, claims, PARTICIPANTS);

        expect(row.itemId).toBe('i1');
        expect(row.claimants).toEqual([
            { participantId: 'p1', name: 'Alex', qty: 2 },
            { participantId: 'p2', name: 'Sam', qty: 1 },
        ]);
        expect(row.claimedQty).toBe(3);
        expect(row.remainingQty).toBe(0);
    });

    it('sums repeated claims from the same participant into one claimant', () => {
        const items = [item('i1', 'Wings', 4, 4)];
        const claims = [claim('i1', 'p1', 1), claim('i1', 'p1', 2)];
        const [row] = buildItemClaimants(items, claims, PARTICIPANTS);

        expect(row.claimants).toHaveLength(1);
        expect(row.claimants[0].qty).toBe(3);
        expect(row.claimedQty).toBe(3);
        expect(row.remainingQty).toBe(1);
    });

    it('reports the remaining quantity on a partially claimed item', () => {
        const items = [item('i1', 'Beers', 6, 5)];
        const claims = [claim('i1', 'p1', 2)];
        const [row] = buildItemClaimants(items, claims, PARTICIPANTS);

        expect(row.claimedQty).toBe(2);
        expect(row.remainingQty).toBe(4);
    });

    it('clamps remaining at 0 when an item is over-claimed', () => {
        const items = [item('i1', 'Beers', 2, 5)];
        const claims = [claim('i1', 'p1', 2), claim('i1', 'p2', 3)];
        const [row] = buildItemClaimants(items, claims, PARTICIPANTS);

        expect(row.claimedQty).toBe(5);
        expect(row.remainingQty).toBe(0);
    });

    it('returns no claimants when nobody has picked the item', () => {
        const items = [item('i1', 'Wings', 3, 4)];
        const [row] = buildItemClaimants(items, [], PARTICIPANTS);

        expect(row.claimants).toEqual([]);
        expect(row.claimedQty).toBe(0);
        expect(row.remainingQty).toBe(3);
    });

    it('only returns rows for kind === "item"', () => {
        const items = [
            item('i1', 'Wings', 1, 10),
            item('t1', 'VAT', 1, 2, 'tax'),
            item('s1', 'Service', 1, 1.5, 'service'),
            item('d1', 'Voucher', 1, 3, 'discount'),
        ];
        const rows = buildItemClaimants(items, [], PARTICIPANTS);

        expect(rows.map((r) => r.itemId)).toEqual(['i1']);
    });

    it('ignores a claim that points at a tax row', () => {
        const items = [item('i1', 'Wings', 2, 4), item('t1', 'VAT', 1, 2, 'tax')];
        const claims = [claim('t1', 'p1', 1)];
        const rows = buildItemClaimants(items, claims, PARTICIPANTS);

        expect(rows).toHaveLength(1);
        expect(rows[0].claimants).toEqual([]);
        expect(rows[0].claimedQty).toBe(0);
        expect(rows[0].remainingQty).toBe(2);
    });

    it('drops claims from a participant who is not on the bill', () => {
        const items = [item('i1', 'Wings', 2, 4)];
        const claims = [claim('i1', 'ghost', 2)];
        const [row] = buildItemClaimants(items, claims, PARTICIPANTS);

        expect(row.claimants).toEqual([]);
        expect(row.claimedQty).toBe(0);
        expect(row.remainingQty).toBe(2);
    });

    it('keeps fractional even-split quantities (0.33) instead of rounding them away', () => {
        const items = [item('i1', 'Sharing platter', 1, 12)];
        const claims = [
            claim('i1', 'p1', 0.33),
            claim('i1', 'p2', 0.33),
            claim('i1', 'p3', 0.33),
        ];
        const [row] = buildItemClaimants(items, claims, PARTICIPANTS);

        expect(row.claimants.map((c) => c.qty)).toEqual([0.33, 0.33, 0.33]);
        expect(row.claimedQty).toBe(0.99);
        expect(row.remainingQty).toBe(0.01);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// buildParticipantLines
// ─────────────────────────────────────────────────────────────────────────────

describe('buildParticipantLines', () => {
    it('returns qty × unitPrice per line, in receipt order', () => {
        const items = [
            item('i1', 'Wings', 3, 4),
            item('i2', 'Beer', 4, 5.5),
            item('i3', 'Fries', 2, 3),
        ];
        // Claims listed back-to-front — output must follow the receipt.
        const claims = [claim('i3', 'p1', 1), claim('i1', 'p1', 2)];
        const lines = buildParticipantLines(items, claims, 'p1', 'GBP');

        expect(lines).toEqual([
            { itemId: 'i1', name: 'Wings', qty: 2, amount: 8 },
            { itemId: 'i3', name: 'Fries', qty: 1, amount: 3 },
        ]);
    });

    it('returns [] for a participant with no claims', () => {
        const items = [item('i1', 'Wings', 3, 4)];
        const claims = [claim('i1', 'p1', 3)];

        expect(buildParticipantLines(items, claims, 'p2', 'GBP')).toEqual([]);
    });

    it('ignores claims on non-item rows', () => {
        const items = [item('i1', 'Wings', 2, 4), item('t1', 'VAT', 1, 2, 'tax')];
        const claims = [claim('t1', 'p1', 1), claim('i1', 'p1', 1)];
        const lines = buildParticipantLines(items, claims, 'p1', 'GBP');

        expect(lines).toEqual([{ itemId: 'i1', name: 'Wings', qty: 1, amount: 4 }]);
    });

    it('prices a fractional even-split share', () => {
        const items = [item('i1', 'Sharing platter', 1, 12)];
        const claims = [claim('i1', 'p1', 0.33)];
        const lines = buildParticipantLines(items, claims, 'p1', 'GBP');

        expect(lines[0].qty).toBe(0.33);
        expect(lines[0].amount).toBe(3.96);
    });

    it('rounds to the currency minor unit — OMR keeps 3dp where GBP keeps 2', () => {
        const items = [item('i1', 'Shawarma', 3, 1.2345)];
        const claims = [claim('i1', 'p1', 2)];

        expect(buildParticipantLines(items, claims, 'p1', 'OMR')[0].amount).toBe(2.469);
        expect(buildParticipantLines(items, claims, 'p1', 'GBP')[0].amount).toBe(2.47);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// formatClaimQty
// ─────────────────────────────────────────────────────────────────────────────

describe('formatClaimQty', () => {
    it('hides an exact qty of 1 and renders everything else', () => {
        expect(formatClaimQty(1)).toBeNull();
        expect(formatClaimQty(2)).toBe('2');
        expect(formatClaimQty(0.33)).toBe('0.33');
        expect(formatClaimQty(0.5)).toBe('0.5');
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// evenShares — the "Split evenly" share vector
// ─────────────────────────────────────────────────────────────────────────────

describe('evenShares', () => {
    // The bug this replaces: round(total / n) for everyone overshoots, and both
    // splitbill-create (1e-9) and splitbill-assign (0.005) reject the result —
    // 1 ÷ 6 → 0.17 × 6 = 1.02, 2 ÷ 3 → 0.67 × 3 = 2.01.
    it.each([
        [1, 3],
        [1, 6],
        [2, 3],
        [5, 3],
        [2, 7],
    ])('splits %p across %p people summing to exactly the total', (total, n) => {
        const shares = evenShares(total, n);

        expect(shares).toHaveLength(n);
        expect(shares.reduce((s, q) => s + q, 0)).toBeCloseTo(total, 9);
        for (const q of shares) {
            expect(q).toBeGreaterThanOrEqual(0);
            // 2dp — claim quantities are stored on a NUMERIC column, not free floats.
            expect(q).toBeCloseTo(Math.round(q * 100) / 100, 9);
        }
    });

    it('hands the rounding remainder to the LAST share', () => {
        expect(evenShares(1, 3)).toEqual([0.33, 0.33, 0.34]);
        expect(evenShares(1, 6)).toEqual([0.17, 0.17, 0.17, 0.17, 0.17, 0.15]);
        expect(evenShares(2, 3)).toEqual([0.67, 0.67, 0.66]);
    });

    it('returns [] when there is nothing (or nobody) to split', () => {
        expect(evenShares(0, 3)).toEqual([]);
        expect(evenShares(-1, 3)).toEqual([]);
        expect(evenShares(2, 0)).toEqual([]);
        expect(evenShares(2, -1)).toEqual([]);
        expect(evenShares(Number.NaN, 3)).toEqual([]);
    });

    it('gives a single participant the whole line', () => {
        expect(evenShares(2, 1)).toEqual([2]);
    });
});
