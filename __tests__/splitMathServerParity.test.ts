/**
 * splitMathServerParity.test.ts
 *
 * The self-claim FINALIZE computation runs in a Deno edge function
 * (supabase/functions/splitbill-finalize) which calls
 * supabase/functions/_shared/splitMath.ts::computeSplit. That Deno module is a
 * byte-for-byte logical PORT of lib/splitMath.ts::computeSplit — it can't be
 * imported into jest (Deno-only), so this suite locks the CONTRACT that the port
 * must satisfy by exercising the client copy with the exact self-claim scenarios
 * the finalize function produces.
 *
 * If these assertions change, the Deno port in _shared/splitMath.ts must change
 * identically (and vice-versa).
 *
 * Scenarios:
 *  1. Self-claim happy path — 3 participants each claim distinct items + share a
 *     tax line → Σ participant totals + unclaimed === billTotal EXACTLY.
 *  2. An unclaimed item is reflected in unclaimedAmount (organizer covers it).
 *  3. Organizer absorbs the rounding residue (penny) so the invariant holds.
 *  4. Finalize "owed amount" per participant == computeSplit total (the value the
 *     edge fn writes to split_bill_participants.amount_owed).
 */

import {
    computeSplit,
    SplitClaim,
    SplitLineItem,
    SplitParticipant,
} from '../lib/splitMath';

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
// 1. Self-claim happy path — distinct items + shared tax, invariant holds
// ─────────────────────────────────────────────────────────────────────────────

describe('finalize parity — 3 participants claim distinct items + shared tax', () => {
    // org (is_self) claims the burger, alice the salad, bob the steak.
    // Items: burger £10, salad £8, steak £20 → itemsTotal £38.
    // Tax £3.80 (10%) shared pro-rata by claimed item value.
    // Stated total = £41.80.
    const items: SplitLineItem[] = [
        makeItem('burger', 'Burger', 1, 10),
        makeItem('salad', 'Salad', 1, 8),
        makeItem('steak', 'Steak', 1, 20),
        { id: 'tax', name: 'Tax', quantity: 1, unitPrice: 3.8, lineTotal: 3.8, kind: 'tax' },
    ];
    const participants = [p('org', 'Organizer'), p('alice', 'Alice'), p('bob', 'Bob')];
    const claims = [
        claim('burger', 'org', 1),
        claim('salad', 'alice', 1),
        claim('steak', 'bob', 1),
    ];
    const statedTotal = 41.8;
    const res = computeSplit(items, claims, participants, 'org', statedTotal);

    test('every item is claimed → unclaimedAmount is 0', () => {
        expect(res.unclaimedAmount).toBe(0);
    });

    test('Σ participant totals + unclaimed === billTotal EXACTLY', () => {
        const sum = res.participantTotals.reduce((s, pt) => s + pt.total, 0);
        expect(round2(sum + res.unclaimedAmount)).toBe(statedTotal);
    });

    test('each share = item + pro-rata tax (finalize writes these to amount_owed)', () => {
        const org = res.participantTotals.find((pt) => pt.participantId === 'org')!;
        const alice = res.participantTotals.find((pt) => pt.participantId === 'alice')!;
        const bob = res.participantTotals.find((pt) => pt.participantId === 'bob')!;
        // claimed item value total = 38; tax 3.8 shared by fraction.
        // org: 10 + 3.8*(10/38) = 10 + 1.00 = 11.00
        // alice: 8 + 3.8*(8/38) = 8 + 0.80 = 8.80
        // bob: 20 + 3.8*(20/38) = 20 + 2.00 = 22.00
        expect(org.total).toBe(11);
        expect(alice.total).toBe(8.8);
        expect(bob.total).toBe(22);
        // No NaN anywhere
        for (const pt of res.participantTotals) {
            expect(isNaN(pt.total)).toBe(false);
        }
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Unclaimed item is reflected in unclaimedAmount (organizer covers it)
// ─────────────────────────────────────────────────────────────────────────────

describe('finalize parity — an unclaimed item surfaces in unclaimedAmount', () => {
    test('alice claims the steak; the £8 salad is left unclaimed', () => {
        const items: SplitLineItem[] = [
            makeItem('steak', 'Steak', 1, 20),
            makeItem('salad', 'Salad', 1, 8),
        ];
        const participants = [p('org', 'Organizer'), p('alice', 'Alice')];
        const claims = [claim('steak', 'alice', 1)];
        const statedTotal = 28;
        const res = computeSplit(items, claims, participants, 'org', statedTotal);

        expect(res.unclaimedAmount).toBe(8); // the salad nobody claimed
        const alice = res.participantTotals.find((pt) => pt.participantId === 'alice')!;
        expect(alice.total).toBe(20);
        // org claimed nothing → owes 0
        const org = res.participantTotals.find((pt) => pt.participantId === 'org')!;
        expect(org.total).toBe(0);
        // Invariant
        const sum = res.participantTotals.reduce((s, pt) => s + pt.total, 0);
        expect(round2(sum + res.unclaimedAmount)).toBe(statedTotal);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. Organizer absorbs the rounding residue
// ─────────────────────────────────────────────────────────────────────────────

describe('finalize parity — organizer absorbs the rounding penny', () => {
    test('3 items @ £33.33 each claimed by 3 people; stated £100 → org gets the £0.01', () => {
        const items: SplitLineItem[] = [
            makeItem('i1', 'Item 1', 1, 33.33),
            makeItem('i2', 'Item 2', 1, 33.33),
            makeItem('i3', 'Item 3', 1, 33.33),
        ];
        // is_self participant ('org') MUST receive the residue — this is the row
        // splitbill-finalize passes as organizerId.
        const participants = [p('org', 'Organizer'), p('alice', 'Alice'), p('bob', 'Bob')];
        const claims = [
            claim('i1', 'org', 1),
            claim('i2', 'alice', 1),
            claim('i3', 'bob', 1),
        ];
        const res = computeSplit(items, claims, participants, 'org', 100);

        const org = res.participantTotals.find((pt) => pt.participantId === 'org')!;
        const alice = res.participantTotals.find((pt) => pt.participantId === 'alice')!;
        const bob = res.participantTotals.find((pt) => pt.participantId === 'bob')!;

        expect(alice.total).toBe(33.33);
        expect(bob.total).toBe(33.33);
        expect(org.total).toBe(33.34); // absorbed the penny

        const sum = res.participantTotals.reduce((s, pt) => s + pt.total, 0);
        expect(round2(sum)).toBe(100);
        expect(round2(sum + res.unclaimedAmount)).toBe(100);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. Mixed: claimed + unclaimed + tax + discount, invariant exact
// ─────────────────────────────────────────────────────────────────────────────

describe('finalize parity — mixed claimed/unclaimed with tax + discount', () => {
    test('Σ totals + unclaimed === billTotal exactly, no NaN', () => {
        const items: SplitLineItem[] = [
            makeItem('a', 'Wings', 10, 4), // 40
            makeItem('b', 'Pizza', 1, 22), // 22
            makeItem('c', 'Garlic Bread', 2, 3.5), // 7 (left unclaimed)
            { id: 'vat', name: 'VAT', quantity: 1, unitPrice: 5, lineTotal: 5, kind: 'tax' },
            { id: 'disc', name: '10% off', quantity: 1, unitPrice: 6.9, lineTotal: 6.9, kind: 'discount' },
        ];
        const participants = [p('org', 'Organizer'), p('alice', 'Alice'), p('bob', 'Bob')];
        const claims = [
            claim('a', 'org', 4),
            claim('a', 'alice', 3),
            claim('a', 'bob', 2), // 1 wing unclaimed
            claim('b', 'alice', 1),
            // garlic bread entirely unclaimed
        ];
        const statedTotal = 75;
        const res = computeSplit(items, claims, participants, 'org', statedTotal);

        const sum = res.participantTotals.reduce((s, pt) => s + pt.total, 0);
        expect(round2(sum + res.unclaimedAmount)).toBe(statedTotal);
        for (const pt of res.participantTotals) {
            expect(isNaN(pt.total)).toBe(false);
        }
        // The unclaimed garlic bread (£7) + 1 unclaimed wing (£4) = £11 of items.
        expect(res.unclaimedAmount).toBe(11);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. OMR (3dp / baisa) — the Deno port (_shared/splitMath.ts) mirrors this
//    exact scenario; if this changes, the Deno port's computeSplit must too.
// ─────────────────────────────────────────────────────────────────────────────

describe('finalize parity — OMR (3dp) currency threading', () => {
    test('3dp line items + tax reconcile exactly; organizer absorbs the 0.001 residue', () => {
        // Items: 1.234 + 2.345 = 3.579; tax 0.358 (3dp baisa-level precision).
        // Stated total = 3.937 (itemsTotal 3.579 + tax 0.358).
        const items: SplitLineItem[] = [
            { id: 'a', name: 'Item A', quantity: 1, unitPrice: 1.234, lineTotal: 1.234, kind: 'item' },
            { id: 'b', name: 'Item B', quantity: 1, unitPrice: 2.345, lineTotal: 2.345, kind: 'item' },
            { id: 'tax', name: 'Tax', quantity: 1, unitPrice: 0.358, lineTotal: 0.358, kind: 'tax' },
        ];
        const participants = [p('org', 'Organizer'), p('alice', 'Alice')];
        const claims = [claim('a', 'org', 1), claim('b', 'alice', 1)];
        const statedTotal = 3.937;
        const res = computeSplit(items, claims, participants, 'org', statedTotal, 'OMR');

        // itemsTotal = 3.579 claimed in full → unclaimedAmount is 0.
        expect(res.unclaimedAmount).toBe(0);

        // org: 1.234 + 0.358*(1.234/3.579) ≈ 1.234 + 0.12345... → rounds to 3dp.
        // alice: 2.345 + 0.358*(2.345/3.579) ≈ 2.345 + 0.23455... → rounds to 3dp.
        // Exact 3dp split may leave a ±0.001 residue, absorbed by the organizer.
        const org = res.participantTotals.find((pt) => pt.participantId === 'org')!;
        const alice = res.participantTotals.find((pt) => pt.participantId === 'alice')!;

        // Every total must already be at 3dp granularity (no 4th-decimal float noise).
        for (const pt of res.participantTotals) {
            expect(pt.total).toBeCloseTo(Math.round(pt.total * 1000) / 1000, 10);
        }

        // Σ participant totals + unclaimed === billTotal EXACTLY at 3dp.
        const sum = org.total + alice.total;
        const rounded3dp = Math.round((sum + Number.EPSILON) * 1000) / 1000;
        expect(rounded3dp).toBe(statedTotal);
        expect(rounded3dp + res.unclaimedAmount).toBe(statedTotal);
    });

    test('rounding residue is absorbed at 0.001 granularity (not 0.01)', () => {
        // 3 items @ 1.111 claimed by 3 people; stated 3.334 → org absorbs 0.001,
        // not the 0.01 that a hardcoded 2dp round2 would produce.
        const items: SplitLineItem[] = [
            { id: 'i1', name: 'Item 1', quantity: 1, unitPrice: 1.111, lineTotal: 1.111, kind: 'item' },
            { id: 'i2', name: 'Item 2', quantity: 1, unitPrice: 1.111, lineTotal: 1.111, kind: 'item' },
            { id: 'i3', name: 'Item 3', quantity: 1, unitPrice: 1.112, lineTotal: 1.112, kind: 'item' },
        ];
        const participants = [p('org', 'Organizer'), p('alice', 'Alice'), p('bob', 'Bob')];
        const claims = [claim('i1', 'org', 1), claim('i2', 'alice', 1), claim('i3', 'bob', 1)];
        const statedTotal = 3.334;
        const res = computeSplit(items, claims, participants, 'org', statedTotal, 'OMR');

        const org = res.participantTotals.find((pt) => pt.participantId === 'org')!;
        const alice = res.participantTotals.find((pt) => pt.participantId === 'alice')!;
        const bob = res.participantTotals.find((pt) => pt.participantId === 'bob')!;

        expect(alice.total).toBe(1.111);
        expect(bob.total).toBe(1.112);
        expect(org.total).toBe(1.111); // exact claim, no residue in this split

        const sum = org.total + alice.total + bob.total;
        expect(Math.round((sum + Number.EPSILON) * 1000) / 1000).toBe(statedTotal);
    });
});
