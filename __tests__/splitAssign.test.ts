/**
 * splitAssign.test.ts
 *
 * Unit tests for the pure validation/merge module the organiser re-assign edge
 * function (supabase/functions/splitbill-assign) runs before it touches the DB.
 * The module imports NOTHING (no Deno globals, no shared modules), so jest can
 * load it straight from supabase/functions/_shared/.
 *
 * The rules under test:
 *  * unknown item / unknown participant / non-item kind → 400
 *  * a single row over the line's own quantity → 400
 *  * the merged per-item total over the line's quantity → 409, naming the item
 *  * duplicate (item, participant) pairs merged by SUM
 *  * qty <= 0 dropped silently (that is how "unassign" is expressed)
 *  * a 'paid' participant is frozen: their existing claims carry forward and any
 *    incoming claim aimed at them is ignored
 *  * fractional quantities (an even 3-way split of one item) are accepted
 *  * claimsSnapshotMatches — the optimistic-concurrency compare the edge
 *    function runs before it replaces anything
 */

import {
    AssignClaim,
    AssignLineItem,
    AssignParticipant,
    buildAssignedClaims,
    claimsSnapshotMatches,
} from '../supabase/functions/_shared/splitAssign';

function item(
    id: string,
    name: string,
    quantity: number,
    kind: AssignLineItem['kind'] = 'item',
): AssignLineItem {
    return { id, name, quantity, kind };
}

function part(id: string, status = 'accepted'): AssignParticipant {
    return { id, status };
}

function claim(lineItemId: string, participantId: string, claimedQty: number): AssignClaim {
    return { lineItemId, participantId, claimedQty };
}

/** Order-insensitive comparison — the module's ordering is an implementation detail. */
function sorted(claims: AssignClaim[]): AssignClaim[] {
    return [...claims].sort((a, b) =>
        `${a.lineItemId}${a.participantId}`.localeCompare(`${b.lineItemId}${b.participantId}`),
    );
}

const ITEMS = [
    item('burger', 'Burger', 2),
    item('salad', 'Salad', 1),
    item('vat', 'VAT', 1, 'tax'),
];
const PARTICIPANTS = [part('org'), part('alice'), part('bob')];

// ─────────────────────────────────────────────────────────────────────────────
// Happy path
// ─────────────────────────────────────────────────────────────────────────────

describe('buildAssignedClaims — happy path', () => {
    it('returns the incoming claims unchanged when they fit', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [
            claim('burger', 'alice', 1),
            claim('burger', 'bob', 1),
            claim('salad', 'org', 1),
        ]);
        expect(res.error).toBeUndefined();
        expect(sorted(res.claims)).toEqual(
            sorted([
                claim('burger', 'alice', 1),
                claim('burger', 'bob', 1),
                claim('salad', 'org', 1),
            ]),
        );
    });

    it('an empty claims array clears every unpaid assignment', () => {
        const res = buildAssignedClaims(
            ITEMS,
            PARTICIPANTS,
            [claim('burger', 'alice', 2)],
            [],
        );
        expect(res.error).toBeUndefined();
        expect(res.claims).toEqual([]);
    });

    it('exactly filling a line is allowed', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [claim('burger', 'alice', 2)]);
        expect(res.error).toBeUndefined();
        expect(res.claims).toEqual([claim('burger', 'alice', 2)]);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Over-claim → 409 naming the item
// ─────────────────────────────────────────────────────────────────────────────

describe('buildAssignedClaims — over-claim', () => {
    it('409s and names the item when two people together exceed the quantity', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [
            claim('salad', 'alice', 1),
            claim('salad', 'bob', 1),
        ]);
        expect(res.error).toEqual({
            status: 409,
            message: 'Only 1 of "Salad" can be assigned',
        });
        expect(res.claims).toEqual([]);
    });

    it('409s when merged duplicates for ONE participant exceed the quantity', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [
            claim('burger', 'alice', 1.5),
            claim('burger', 'alice', 1.5),
        ]);
        expect(res.error?.status).toBe(409);
        expect(res.error?.message).toBe('Only 2 of "Burger" can be assigned');
    });

    it('reports the available quantity NET of what a paid participant locked', () => {
        const participants = [part('org'), part('alice'), part('bob', 'paid')];
        const res = buildAssignedClaims(
            ITEMS,
            participants,
            [claim('burger', 'bob', 1)],
            [claim('burger', 'alice', 2)],
        );
        expect(res.error).toEqual({
            status: 409,
            message: 'Only 1 of "Burger" can be assigned',
        });
    });

    it('409s with a "fully claimed" message when a paid participant holds the whole line', () => {
        const participants = [part('org'), part('alice'), part('bob', 'paid')];
        const res = buildAssignedClaims(
            ITEMS,
            participants,
            [claim('salad', 'bob', 1)],
            [claim('salad', 'alice', 1)],
        );
        expect(res.error).toEqual({
            status: 409,
            message: '"Salad" is already fully claimed by someone who has paid',
        });
    });

    it('a single row above the line quantity is a 400, not a 409', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [claim('salad', 'alice', 3)]);
        expect(res.error?.status).toBe(400);
        expect(res.error?.message).toBe(
            'Cannot assign 3 of "Salad" — the receipt only has 1',
        );
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Paid participants are frozen
// ─────────────────────────────────────────────────────────────────────────────

describe('buildAssignedClaims — paid participants are frozen', () => {
    const participants = [part('org'), part('alice'), part('bob', 'paid')];

    it("carries a paid participant's existing claims forward untouched", () => {
        const res = buildAssignedClaims(
            ITEMS,
            participants,
            [claim('salad', 'bob', 1), claim('burger', 'alice', 2)],
            [claim('burger', 'org', 2)],
        );
        expect(res.error).toBeUndefined();
        expect(sorted(res.claims)).toEqual(
            sorted([claim('burger', 'org', 2), claim('salad', 'bob', 1)]),
        );
    });

    it('ignores incoming claims aimed at a paid participant', () => {
        const res = buildAssignedClaims(
            ITEMS,
            participants,
            [claim('salad', 'bob', 1)],
            [claim('burger', 'bob', 2), claim('burger', 'alice', 1)],
        );
        expect(res.error).toBeUndefined();
        // bob keeps ONLY his existing salad; the burger row aimed at him is dropped.
        expect(sorted(res.claims)).toEqual(
            sorted([claim('burger', 'alice', 1), claim('salad', 'bob', 1)]),
        );
    });

    it('an empty claims array cannot strip a paid participant', () => {
        const res = buildAssignedClaims(
            ITEMS,
            participants,
            [claim('salad', 'bob', 1), claim('burger', 'alice', 1)],
            [],
        );
        expect(res.error).toBeUndefined();
        expect(res.claims).toEqual([claim('salad', 'bob', 1)]);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Merging + zero-qty
// ─────────────────────────────────────────────────────────────────────────────

describe('buildAssignedClaims — merging and unassign', () => {
    it('merges duplicate (item, participant) pairs by summing', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [
            claim('burger', 'alice', 1),
            claim('burger', 'alice', 1),
        ]);
        expect(res.error).toBeUndefined();
        expect(res.claims).toEqual([claim('burger', 'alice', 2)]);
    });

    it('drops qty 0 and negative rows silently (that is "unassign")', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [claim('burger', 'alice', 2)], [
            claim('burger', 'alice', 0),
            claim('salad', 'bob', -1),
            claim('burger', 'bob', 2),
        ]);
        expect(res.error).toBeUndefined();
        expect(res.claims).toEqual([claim('burger', 'bob', 2)]);
    });

    it('a merged pair summing to 0 is dropped, not stored', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [
            claim('salad', 'alice', 0),
            claim('salad', 'alice', 0),
        ]);
        expect(res.error).toBeUndefined();
        expect(res.claims).toEqual([]);
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Bad references → 400
// ─────────────────────────────────────────────────────────────────────────────

describe('buildAssignedClaims — 400s', () => {
    it('rejects an item that is not on this bill', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [claim('ghost', 'alice', 1)]);
        expect(res.error).toEqual({
            status: 400,
            message: 'Claim references an item not on this bill: ghost',
        });
    });

    it('rejects a non-item line (tax/service/discount)', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [claim('vat', 'alice', 1)]);
        expect(res.error).toEqual({
            status: 400,
            message: 'Only "item" rows can be assigned (not tax/service/discount)',
        });
    });

    it('rejects a participant who is not on this bill', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [claim('burger', 'mallory', 1)]);
        expect(res.error).toEqual({
            status: 400,
            message: 'Claim references someone who is not on this bill: mallory',
        });
    });

    it('rejects a non-finite qty', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [
            { lineItemId: 'burger', participantId: 'alice', claimedQty: Number.NaN },
        ]);
        expect(res.error).toEqual({ status: 400, message: 'claimedQty must be a finite number' });
    });

    it('rejects a non-array claims payload', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], null);
        expect(res.error).toEqual({ status: 400, message: 'claims must be an array' });
    });

    it('rejects a malformed claim row', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], ['nope']);
        expect(res.error).toEqual({ status: 400, message: 'Each claim must be an object' });
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// Fractional quantities
// ─────────────────────────────────────────────────────────────────────────────

describe('buildAssignedClaims — fractional quantities', () => {
    it('accepts an even 3-way split expressed as 0.33 each', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [
            claim('salad', 'org', 0.33),
            claim('salad', 'alice', 0.33),
            claim('salad', 'bob', 0.33),
        ]);
        expect(res.error).toBeUndefined();
        expect(res.claims).toHaveLength(3);
    });

    it('accepts thirds that land slightly over 1 (inside the 0.005 tolerance)', () => {
        // A rounded-up third: 3 × 0.3333334 = 1.0000002, over the line quantity but
        // well inside the tolerance — the organiser must not be blocked by this.
        const third = 0.3333334;
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [
            claim('salad', 'org', third),
            claim('salad', 'alice', third),
            claim('salad', 'bob', third),
        ]);
        expect(third * 3).toBeGreaterThan(1);
        expect(res.error).toBeUndefined();
        expect(res.claims).toHaveLength(3);
    });

    it('still 409s once the fractional total clears the tolerance', () => {
        const res = buildAssignedClaims(ITEMS, PARTICIPANTS, [], [
            claim('salad', 'org', 0.34),
            claim('salad', 'alice', 0.34),
            claim('salad', 'bob', 0.34),
        ]);
        expect(res.error?.status).toBe(409);
        expect(res.error?.message).toContain('"Salad"');
    });
});

// ─────────────────────────────────────────────────────────────────────────────
// claimsSnapshotMatches — optimistic concurrency
// ─────────────────────────────────────────────────────────────────────────────

describe('claimsSnapshotMatches', () => {
    const EXISTING = [
        claim('burger', 'alice', 1),
        claim('burger', 'bob', 1),
        claim('salad', 'org', 1),
    ];

    it('matches the same set in a different order', () => {
        expect(claimsSnapshotMatches(EXISTING, [
            claim('salad', 'org', 1),
            claim('burger', 'bob', 1),
            claim('burger', 'alice', 1),
        ])).toBe(true);
    });

    it('does NOT match when someone moved a qty', () => {
        expect(claimsSnapshotMatches(EXISTING, [
            claim('burger', 'alice', 1.5),
            claim('burger', 'bob', 1),
            claim('salad', 'org', 1),
        ])).toBe(false);
    });

    it('does NOT match when a row was added or removed', () => {
        expect(claimsSnapshotMatches(EXISTING, [...EXISTING, claim('salad', 'bob', 1)])).toBe(false);
        expect(claimsSnapshotMatches(EXISTING, EXISTING.slice(1))).toBe(false);
    });

    it('does NOT match when the same qty sits on a different person', () => {
        expect(claimsSnapshotMatches(EXISTING, [
            claim('burger', 'alice', 1),
            claim('burger', 'carol', 1),
            claim('salad', 'org', 1),
        ])).toBe(false);
    });

    it('tolerates NUMERIC float noise on the qty', () => {
        expect(claimsSnapshotMatches(EXISTING, [
            claim('burger', 'alice', 1.0000000001),
            claim('burger', 'bob', 1),
            claim('salad', 'org', 1),
        ])).toBe(true);
    });

    it('skips the check entirely for an older client that sends nothing', () => {
        expect(claimsSnapshotMatches(EXISTING, undefined)).toBe(true);
        expect(claimsSnapshotMatches(EXISTING, null)).toBe(true);
    });

    it('two empty snapshots match', () => {
        expect(claimsSnapshotMatches([], [])).toBe(true);
    });
});
