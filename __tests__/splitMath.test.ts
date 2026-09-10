/**
 * Unit tests for lib/splitMath.ts
 *
 * Covers ≥ 12 assertions:
 *  1. reconcileReceipt — worked example from spec (£50+£25+£10+£14=£99 vs £100 stated → remainder £1)
 *  2. reconcileReceipt — exact match (reconciled = true, remainder = 0)
 *  3. remainingQtyForItem — full claim
 *  4. remainingQtyForItem — partial claim
 *  5. remainingQtyForItem — no claims → quantity unchanged
 *  6. computeSplit — simple single-item full claim (wings: qty=10 @ £4, claimant owes £40)
 *  7. computeSplit — per-item partial claims + unclaimed remainder
 *  8. computeSplit — tax pro-rated by share of itemsTotal
 *  9. computeSplit — discount pro-rated
 * 10. computeSplit — rounding reconciliation: 3-way split of £100 (£33.33 residue → organizer)
 * 11. computeSplit — unclaimed item amounts when items left unclaimed
 * 12. computeSplit — even-split via fractional qty = lineTotal / n
 * 13. computeSplit — divide-by-zero guard (no claims → all zero, unclaimed = itemsTotal)
 * 14. computeSplit — global invariant under the itemsTotal pro-rata basis:
 *     Σ participantTotals.total + unclaimedTotal === the receipt's computed total
 * 15. computeSplit — a participant's total is identical before and after another
 *     participant claims (the whole reason the basis is itemsTotal)
 * 16. computeSplit — unclaimedTotal on a partially-claimed receipt with tax
 * 17. OMR (3dp) threading — unaffected by the basis change
 */

import {
    computeSplit,
    reconcileReceipt,
    remainingQtyForItem,
    RECONCILE_EPSILON,
    SplitClaim,
    SplitLineItem,
    SplitParticipant,
} from '../lib/splitMath';

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function round2(n: number) {
    return Math.round(n * 100) / 100;
}

function makeItem(
    id: string,
    name: string,
    quantity: number,
    unitPrice: number,
    kind: SplitLineItem['kind'] = 'item',
): SplitLineItem {
    return { id, name, quantity, unitPrice, lineTotal: round2(quantity * unitPrice), kind };
}

function p(id: string, name: string): SplitParticipant {
    return { id, name };
}

function claim(lineItemId: string, participantId: string, claimedQty: number): SplitClaim {
    return { lineItemId, participantId, claimedQty };
}

// ─────────────────────────────────────────────────────────────────────────────
// 1 & 2. reconcileReceipt
// ─────────────────────────────────────────────────────────────────────────────

describe('reconcileReceipt', () => {
    test('spec example: £50+£25+£10+£14=£99 vs stated £100 → remainder £1, not reconciled', () => {
        const items: SplitLineItem[] = [
            makeItem('a', 'Food', 1, 50),
            makeItem('b', 'Drinks', 1, 25),
            makeItem('c', 'Desserts', 1, 10),
            { id: 'd', name: 'Service', quantity: 1, unitPrice: 14, lineTotal: 14, kind: 'service' },
        ];
        const res = reconcileReceipt(items, 100);
        expect(res.itemsSum).toBe(85);       // 50+25+10
        expect(res.computedTotal).toBe(99);  // 85 + 14 service
        expect(res.remainder).toBe(1);       // 100 − 99
        expect(res.reconciled).toBe(false);
    });

    test('exact match: reconciled = true, remainder = 0', () => {
        const items: SplitLineItem[] = [
            makeItem('a', 'Main', 2, 15),       // 30
            { id: 'b', name: 'VAT', quantity: 1, unitPrice: 6, lineTotal: 6, kind: 'tax' },
            { id: 'c', name: 'Discount', quantity: 1, unitPrice: 6, lineTotal: 6, kind: 'discount' },
        ];
        const res = reconcileReceipt(items, 30); // 30 + 6 − 6 = 30
        expect(res.computedTotal).toBe(30);
        expect(res.remainder).toBe(0);
        expect(res.reconciled).toBe(true);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3–5. remainingQtyForItem
// ─────────────────────────────────────────────────────────────────────────────

describe('remainingQtyForItem', () => {
    const wings = makeItem('wings', 'Wings', 10, 4); // qty = 10

    test('full claim → 0 remaining', () => {
        const claims: SplitClaim[] = [claim('wings', 'alice', 10)];
        expect(remainingQtyForItem(wings, claims)).toBe(0);
    });

    test('partial claim (6/10) → 4 remaining', () => {
        const claims: SplitClaim[] = [claim('wings', 'alice', 6)];
        expect(remainingQtyForItem(wings, claims)).toBe(4);
    });

    test('no claims → full quantity remaining', () => {
        expect(remainingQtyForItem(wings, [])).toBe(10);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. computeSplit — single-item full claim (wings example from spec)
// ─────────────────────────────────────────────────────────────────────────────

describe('computeSplit — wings example', () => {
    test('claimant owes £40 for 10 wings @ £4', () => {
        const items = [makeItem('wings', 'Wings', 10, 4)];
        const participants = [p('alice', 'Alice')];
        const claims = [claim('wings', 'alice', 10)];
        const res = computeSplit(items, claims, participants, 'alice', 40);

        expect(res.participantTotals).toHaveLength(1);
        expect(res.participantTotals[0].total).toBe(40);
        expect(res.unclaimedAmount).toBe(0);
        expect(res.unclaimedTotal).toBe(0);
        expect(res.billTotal).toBe(40);
        expect(res.itemsTotal).toBe(40);
        expect(res.reconciled).toBe(true);
        // Invariant
        expect(round2(res.participantTotals[0].total + res.unclaimedTotal)).toBe(res.billTotal);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. Per-item partial claims + unclaimed remainder
// ─────────────────────────────────────────────────────────────────────────────

describe('computeSplit — partial claims', () => {
    test('alice claims 6 of 10 wings; 4 wings (£16) remain unclaimed', () => {
        const items = [makeItem('wings', 'Wings', 10, 4)]; // lineTotal = 40
        const participants = [p('alice', 'Alice')];
        const claims = [claim('wings', 'alice', 6)];
        const res = computeSplit(items, claims, participants, 'alice', 40);

        expect(res.participantTotals[0].itemsSubtotal).toBe(24); // 6 × 4
        expect(res.unclaimedAmount).toBe(16);                    // 4 × 4
        expect(res.unclaimedTotal).toBe(16);                     // no extras → same as unclaimedAmount
        // Invariant
        expect(round2(res.participantTotals[0].total + res.unclaimedTotal)).toBe(res.billTotal);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. Tax pro-rata by share of itemsTotal
// ─────────────────────────────────────────────────────────────────────────────

describe('computeSplit — tax pro-rata', () => {
    test('tax split by share of itemsTotal: alice claims 3×£10, bob 1×£10, tax £4 → £3 / £1', () => {
        const items: SplitLineItem[] = [
            makeItem('burger', 'Burger', 4, 10),
            { id: 'vat', name: 'VAT', quantity: 1, unitPrice: 4, lineTotal: 4, kind: 'tax' },
        ];
        const participants = [p('alice', 'Alice'), p('bob', 'Bob')];
        const claims = [
            claim('burger', 'alice', 3),
            claim('burger', 'bob', 1),
        ];
        const res = computeSplit(items, claims, participants, 'alice', 44);

        const alice = res.participantTotals.find((pt) => pt.participantId === 'alice')!;
        const bob = res.participantTotals.find((pt) => pt.participantId === 'bob')!;

        expect(alice.itemsSubtotal).toBe(30); // 3 × 10
        expect(bob.itemsSubtotal).toBe(10);   // 1 × 10
        // Basis is itemsTotal (£40). Every item is claimed here, so these numbers
        // are unchanged from the old claimedItemsValue basis.
        expect(alice.taxShare).toBe(3);        // 4 × (30/40)
        expect(bob.taxShare).toBe(1);          // 4 × (10/40)
        expect(res.unclaimedTotal).toBe(0);
        // Invariant
        const total = round2(alice.total + bob.total + res.unclaimedTotal);
        expect(total).toBe(res.billTotal);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 9. Discount pro-rated
// ─────────────────────────────────────────────────────────────────────────────

describe('computeSplit — discount pro-rata', () => {
    test('50% discount allocated proportionally to claimed items', () => {
        const items: SplitLineItem[] = [
            makeItem('a', 'Item A', 2, 10), // 20
            makeItem('b', 'Item B', 2, 10), // 20
            { id: 'disc', name: 'Discount', quantity: 1, unitPrice: 20, lineTotal: 20, kind: 'discount' },
        ];
        const participants = [p('alice', 'Alice'), p('bob', 'Bob')];
        const claims = [
            claim('a', 'alice', 2), // alice: 20
            claim('b', 'bob', 2),   // bob:   20
        ];
        const res = computeSplit(items, claims, participants, 'alice', 20);

        const alice = res.participantTotals.find((pt) => pt.participantId === 'alice')!;
        const bob = res.participantTotals.find((pt) => pt.participantId === 'bob')!;

        // Each pays 20 − 10 discount share = 10 (20/40 of the £20 discount each;
        // itemsTotal === claimedItemsValue here, so the basis change is a no-op)
        expect(alice.discountShare).toBe(10);
        expect(bob.discountShare).toBe(10);
        expect(alice.total).toBe(10);
        expect(bob.total).toBe(10);

        // Invariant
        expect(round2(alice.total + bob.total + res.unclaimedTotal)).toBe(res.billTotal);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 10. Rounding reconciliation — penny goes to organizer
// ─────────────────────────────────────────────────────────────────────────────

describe('computeSplit — rounding reconciliation', () => {
    test('3-way even split: leftover penny assigned to organizer', () => {
        // 3 separate items each at £33.33 (not £33.34). Stated total is £100.
        // Sum of lineTotals = £99.99 but stated total = £100.
        // Each person claims one item. round2(33.33 + 33.33 + 33.33) = £99.99.
        // Reconciliation must assign the £0.01 diff to the organizer.
        const items: SplitLineItem[] = [
            makeItem('i1', 'Item 1', 1, 33.33),  // lineTotal = 33.33
            makeItem('i2', 'Item 2', 1, 33.33),  // lineTotal = 33.33
            makeItem('i3', 'Item 3', 1, 33.33),  // lineTotal = 33.33
        ];
        const participants = [p('org', 'Organizer'), p('alice', 'Alice'), p('bob', 'Bob')];
        const claims = [
            claim('i1', 'org', 1),
            claim('i2', 'alice', 1),
            claim('i3', 'bob', 1),
        ];
        // Stated total = £100 (receipt says £100, but sum of items = £99.99)
        const res = computeSplit(items, claims, participants, 'org', 100);

        // The invariant MUST hold exactly
        const sumTotals = res.participantTotals.reduce((s, pt) => s + pt.total, 0);
        expect(round2(sumTotals + res.unclaimedTotal)).toBe(100);

        // No unclaimed item quantity (and so nothing extra for the organizer)
        expect(res.unclaimedAmount).toBe(0);
        expect(res.unclaimedTotal).toBe(0);

        // Σ totals == 100 exactly (penny goes to organizer)
        expect(round2(sumTotals)).toBe(100);

        // Organizer gets the extra penny: £33.33 + £0.01 = £33.34
        const organizer = res.participantTotals.find((pt) => pt.participantId === 'org')!;
        const alice = res.participantTotals.find((pt) => pt.participantId === 'alice')!;
        const bob = res.participantTotals.find((pt) => pt.participantId === 'bob')!;
        expect(alice.total).toBe(33.33);
        expect(bob.total).toBe(33.33);
        expect(organizer.total).toBe(33.34); // absorbed the penny
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 11. Unclaimed remainder — items left unclaimed
// ─────────────────────────────────────────────────────────────────────────────

describe('computeSplit — unclaimed remainder', () => {
    test('half the items unclaimed → unclaimedAmount reflects unclaimed portion', () => {
        const items = [
            makeItem('a', 'Steak', 2, 20), // 40
            makeItem('b', 'Salad', 2, 5),  // 10
        ];
        const participants = [p('alice', 'Alice')];
        // alice only claims the steaks
        const claims = [claim('a', 'alice', 2)];
        const res = computeSplit(items, claims, participants, 'alice', 50);

        expect(res.unclaimedAmount).toBe(10);          // the 2 salads unclaimed
        expect(res.unclaimedTotal).toBe(10);           // no extras on this receipt
        expect(res.participantTotals[0].total).toBe(40);
        // Invariant
        expect(round2(res.participantTotals[0].total + res.unclaimedTotal)).toBe(res.billTotal);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 12. Even-split via fractional qty
// ─────────────────────────────────────────────────────────────────────────────

describe('computeSplit — even-split via fractional qty', () => {
    test('2-way split of a single £30 item: each claim qty=0.5 → each owes £15', () => {
        const items = [makeItem('pizza', 'Pizza', 1, 30)];
        const participants = [p('alice', 'Alice'), p('bob', 'Bob')];
        const claims = [
            claim('pizza', 'alice', 0.5),
            claim('pizza', 'bob', 0.5),
        ];
        const res = computeSplit(items, claims, participants, 'alice', 30);

        const alice = res.participantTotals.find((pt) => pt.participantId === 'alice')!;
        const bob = res.participantTotals.find((pt) => pt.participantId === 'bob')!;

        expect(alice.total).toBe(15);
        expect(bob.total).toBe(15);
        expect(res.unclaimedAmount).toBe(0);
        expect(res.unclaimedTotal).toBe(0);
        // Invariant
        expect(round2(alice.total + bob.total + res.unclaimedTotal)).toBe(res.billTotal);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 13. Divide-by-zero guard (no claims → all zero, unclaimed = itemsTotal)
// ─────────────────────────────────────────────────────────────────────────────

describe('computeSplit — divide-by-zero guard', () => {
    test('no claims at all → participant totals are 0, unclaimedAmount = itemsTotal, no NaN', () => {
        // Pure items only (no tax) to keep the invariant clean:
        // unclaimedAmount = itemsTotal = billTotal, all participant totals = 0
        const items = [
            makeItem('a', 'Burger', 2, 10), // 20
            makeItem('b', 'Fries', 2, 5),   // 10
        ];
        const participants = [p('alice', 'Alice'), p('bob', 'Bob')];
        const res = computeSplit(items, [], participants, 'alice', 30);

        // All participant totals must be 0 (no claim → no share)
        for (const pt of res.participantTotals) {
            expect(pt.itemsSubtotal).toBe(0);
            expect(pt.taxShare).toBe(0);
            expect(pt.serviceShare).toBe(0);
            expect(pt.discountShare).toBe(0);
            expect(pt.total).toBe(0);
            expect(isNaN(pt.total)).toBe(false);
        }
        // All item value is unclaimed
        expect(res.unclaimedAmount).toBe(30); // itemsTotal = 30 (all unclaimed)
        expect(res.unclaimedTotal).toBe(30);  // no extras → same figure
    });

    test('no claims with tax: unclaimedAmount = itemsTotal (tax not in unclaimed)', () => {
        const items = [
            makeItem('a', 'Burger', 2, 10), // 20
            { id: 'vat', name: 'VAT', quantity: 1, unitPrice: 4, lineTotal: 4, kind: 'tax' as const },
        ];
        const participants = [p('alice', 'Alice'), p('bob', 'Bob')];
        const res = computeSplit(items, [], participants, 'alice', 24);

        // All participant totals 0 (claimedItemsValue = 0, no reconciliation applied)
        for (const pt of res.participantTotals) {
            expect(pt.total).toBe(0);
            expect(isNaN(pt.total)).toBe(false);
        }
        // unclaimedAmount = itemsTotal = 20 (tax not counted in unclaimed)
        expect(res.unclaimedAmount).toBe(20);
        // unclaimedTotal DOES carry the tax: nothing is claimed, so all £4 of VAT
        // rides along with the unclaimed items → the organizer covers £24.
        expect(res.unclaimedTotal).toBe(24);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 14. Global invariant across a complex scenario
// ─────────────────────────────────────────────────────────────────────────────

describe('computeSplit — global invariant', () => {
    // Wings 10×£4 = 40, Pizza £22, Garlic bread 2×£3.50 = 7 → itemsTotal £69.
    // VAT £5 and 10% off £6.90 → extras = −£1.90, computed total = £67.10.
    const items: SplitLineItem[] = [
        makeItem('a', 'Wings', 10, 4),   // 40
        makeItem('b', 'Pizza', 1, 22),   // 22
        makeItem('c', 'Garlic Bread', 2, 3.5), // 7
        { id: 'vat', name: 'VAT', quantity: 1, unitPrice: 5, lineTotal: 5, kind: 'tax' },
        { id: 'disc', name: '10% off', quantity: 1, unitPrice: 6.9, lineTotal: 6.9, kind: 'discount' },
    ];
    const participants = [p('alice', 'Alice'), p('bob', 'Bob'), p('carol', 'Carol')];
    const claims = [
        claim('a', 'alice', 4),
        claim('a', 'bob', 3),
        claim('a', 'carol', 2),
        // 1 wing unclaimed
        claim('b', 'alice', 1),
        // garlic bread entirely unclaimed
    ];
    const computedTotal = 67.1; // 69 + 5 − 6.9

    test('partially claimed: Σ totals + unclaimedTotal === the receipt computed total', () => {
        // CHANGED: previously asserted `Σ totals + unclaimedAmount === 75`. Under
        // the old claimedItemsValue basis the claimants absorbed the whole stated
        // total minus the unclaimed item value, so a £7.90 discrepancy the lines
        // never explained was silently loaded onto them. Pro-rating over
        // itemsTotal means a claimant owes exactly their own items + their slice
        // of the extras, so the discrepancy is left unallocated and `reconciled`
        // is what flags it.
        const res = computeSplit(items, claims, participants, 'alice', 75);
        expect(res.reconciled).toBe(false);

        const sumTotals = res.participantTotals.reduce((s, pt) => s + pt.total, 0);
        expect(round2(sumTotals + res.unclaimedTotal)).toBe(computedTotal);

        expect(res.unclaimedAmount).toBe(11);  // 1 wing (£4) + all garlic bread (£7)
        expect(res.unclaimedTotal).toBe(10.7); // £11 of items − £0.30 of net extras
        // Validate no NaN
        for (const pt of res.participantTotals) {
            expect(isNaN(pt.total)).toBe(false);
        }
    });

    test('partially claimed + a stated total that reconciles: Σ totals + unclaimedTotal === billTotal', () => {
        const res = computeSplit(items, claims, participants, 'alice', computedTotal);
        expect(res.reconciled).toBe(true);
        const sumTotals = res.participantTotals.reduce((s, pt) => s + pt.total, 0);
        expect(round2(sumTotals + res.unclaimedTotal)).toBe(res.billTotal);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 15. A participant's total does not move when someone ELSE claims
//     (the reason the pro-rata basis is itemsTotal, not claimedItemsValue)
// ─────────────────────────────────────────────────────────────────────────────

describe('computeSplit — a total never changes when another participant claims', () => {
    // Item A £20 + Item B £30 → itemsTotal £50. VAT £5, service £4, discount £3
    // → extras £6, so the receipt totals £56.
    const items: SplitLineItem[] = [
        makeItem('a', 'Item A', 1, 20),
        makeItem('b', 'Item B', 1, 30),
        { id: 'vat', name: 'VAT', quantity: 1, unitPrice: 5, lineTotal: 5, kind: 'tax' },
        { id: 'svc', name: 'Service', quantity: 1, unitPrice: 4, lineTotal: 4, kind: 'service' },
        { id: 'disc', name: 'Discount', quantity: 1, unitPrice: 3, lineTotal: 3, kind: 'discount' },
    ];
    // 'org' is the organizer and claims nothing, so the rounding residue can
    // never land on alice or bob.
    const participants = [p('org', 'Organizer'), p('alice', 'Alice'), p('bob', 'Bob')];
    const statedTotal = 56;

    test('alice pays the same whether or not bob has claimed yet', () => {
        const before = computeSplit(items, [claim('a', 'alice', 1)], participants, 'org', statedTotal);
        const after = computeSplit(
            items,
            [claim('a', 'alice', 1), claim('b', 'bob', 1)],
            participants,
            'org',
            statedTotal,
        );

        const aliceBefore = before.participantTotals.find((pt) => pt.participantId === 'alice')!;
        const aliceAfter = after.participantTotals.find((pt) => pt.participantId === 'alice')!;

        // 20 + 5×(20/50) + 4×(20/50) − 3×(20/50) = 20 + 2 + 1.60 − 1.20 = £22.40.
        // The old basis charged her 20 + 5 + 4 − 3 = £26 while she was the only
        // claimant, then dropped her to £22.40 the moment bob claimed — the exact
        // bug this change removes, since she has already paid by then.
        expect(aliceBefore.total).toBe(22.4);
        expect(aliceAfter.total).toBe(22.4);
        expect(aliceAfter).toEqual(aliceBefore); // every share line identical too

        const bobAfter = after.participantTotals.find((pt) => pt.participantId === 'bob')!;
        expect(bobAfter.total).toBe(33.6); // 30 + 3 + 2.40 − 1.80

        // Only alice claimed → the organizer carries item B plus its extras.
        expect(before.unclaimedAmount).toBe(30);
        expect(before.unclaimedTotal).toBe(33.6);
        expect(round2(aliceBefore.total + before.unclaimedTotal)).toBe(statedTotal);

        // Everything claimed → nothing is left with the organizer.
        expect(after.unclaimedTotal).toBe(0);
        expect(round2(aliceAfter.total + bobAfter.total + after.unclaimedTotal)).toBe(statedTotal);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 16. unclaimedTotal on a partially-claimed receipt with tax
// ─────────────────────────────────────────────────────────────────────────────

describe('computeSplit — unclaimedTotal carries the unclaimed items extras', () => {
    test('organizer covers the unclaimed salad AND the salad share of the VAT', () => {
        // Steak £20 + Salad £8 → itemsTotal £28; VAT £2.80 → stated total £30.80.
        const items: SplitLineItem[] = [
            makeItem('steak', 'Steak', 1, 20),
            makeItem('salad', 'Salad', 1, 8),
            { id: 'vat', name: 'VAT', quantity: 1, unitPrice: 2.8, lineTotal: 2.8, kind: 'tax' },
        ];
        const participants = [p('org', 'Organizer'), p('alice', 'Alice')];
        const res = computeSplit(items, [claim('steak', 'alice', 1)], participants, 'org', 30.8);

        const alice = res.participantTotals.find((pt) => pt.participantId === 'alice')!;
        expect(alice.taxShare).toBe(2); // 2.80 × (20/28) — NOT the whole £2.80
        expect(alice.total).toBe(22);

        expect(res.unclaimedAmount).toBe(8);  // salad item value only
        expect(res.unclaimedTotal).toBe(8.8); // salad + its £0.80 slice of the VAT
        expect(round2(alice.total + res.unclaimedTotal)).toBe(res.billTotal);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 17. OMR (3dp / baisa) threading — currency param preserves the 3rd decimal
// ─────────────────────────────────────────────────────────────────────────────

describe('reconcileReceipt / computeSplit — OMR (3dp) currency threading', () => {
    test('reconcileReceipt rounds to 3dp (baisa) when currency is OMR', () => {
        const items: SplitLineItem[] = [
            { id: 'a', name: 'Item', quantity: 1, unitPrice: 1.2345, lineTotal: 1.2345, kind: 'item' },
        ];
        const res = reconcileReceipt(items, 1.235, 'OMR');
        expect(res.itemsSum).toBe(1.235); // 1.2345 rounds to 3dp, not truncated to 1.23
        expect(res.remainder).toBe(0);
        expect(res.reconciled).toBe(true);
    });

    test('reconcileReceipt defaults to GBP 2dp when no currency passed (unchanged behavior)', () => {
        const items: SplitLineItem[] = [
            { id: 'a', name: 'Item', quantity: 1, unitPrice: 1.2345, lineTotal: 1.2345, kind: 'item' },
        ];
        const res = reconcileReceipt(items, 1.23);
        expect(res.itemsSum).toBe(1.23); // rounds to 2dp
    });

    test('computeSplit preserves the 3rd decimal (baisa) for OMR', () => {
        // Built directly (not via makeItem, which hardcodes 2dp rounding for
        // lineTotal) so the 1.2345 input isn't truncated before it reaches computeSplit.
        const items: SplitLineItem[] = [
            { id: 'a', name: 'Item', quantity: 1, unitPrice: 1.2345, lineTotal: 1.2345, kind: 'item' },
        ];
        const participants = [p('alice', 'Alice')];
        const claims = [claim('a', 'alice', 1)];
        const res = computeSplit(items, claims, participants, 'alice', undefined, 'OMR');
        expect(res.itemsTotal).toBe(1.235);
        expect(res.participantTotals[0].total).toBe(1.235);
    });
});
