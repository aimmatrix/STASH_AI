/* eslint-disable import/first */
/**
 * __tests__/computeExposure.test.ts
 *
 * The "You owe / Owed to you" pair (hooks/useSplitBills). MONEY MATH — these
 * are the two figures on the dashboard card AND at the top of the Split Bills
 * hub, so a drift here is a drift the user sees in two places at once.
 *
 * This math used to live inline in components/SplitBillCard.tsx with no test
 * behind it; it moved into the hook so the hub could read the same numbers.
 *
 * Coverage:
 *  1. creator, owed_to_me — other participants' outstanding sums into owesYou
 *  2. creator — the creator's own row never counts as owing themselves
 *  3. paid / declined participants drop out
 *  4. partially-paid participant contributes only the remainder
 *  5. cancelled bills are excluded entirely
 *  6. participant on someone else's bill — outstanding lands in youOwe
 *  7. …denominated in the participant's OWN locked currency, not the bill's
 *  8. creator on an i_owe_them bill — the self row is what they owe
 *  9. participant on an i_owe_them bill — outstanding lands in owesYou
 * 10. activeCount counts bills with exposure, not bills
 * 11. FX: a non-viewer currency converts through the supplied rate
 * 12. FX: a leg with no rate is skipped, never guessed
 * 13. exposureRatesUsable gates on every currency having a rate
 * 14. no userId → empty exposure
 * 15. countPendingInvites — only other people's open bills where I'm pending
 */

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getUser: jest.fn() },
        from: jest.fn(),
        channel: jest.fn(),
        removeChannel: jest.fn(),
        functions: { invoke: jest.fn() },
    },
}));

import type { SplitBillParticipant } from '../lib/splitBill';
import {
    computeExposure,
    countPendingInvites,
    exposureRatesUsable,
    sumExposureInUserCurrency,
    type DebtBill,
} from '../hooks/useSplitBills';

const ME = 'me-1';
const THEM = 'them-1';

function bill(over: Partial<DebtBill> & { id: string }): DebtBill {
    return {
        creator_id: ME,
        title: 'Bill',
        currency: 'GBP',
        status: 'open',
        direction: 'owed_to_me',
        payee_contact_name: null,
        ...over,
    } as DebtBill;
}

/** A participant row with only the columns the exposure math actually reads. */
function part(billId: string, over: Partial<SplitBillParticipant>): SplitBillParticipant {
    return {
        id: `${billId}-${over.user_id ?? over.contact_name ?? 'p'}`,
        split_bill_id: billId,
        user_id: null,
        contact_name: null,
        amount_owed: 0,
        amount_paid: 0,
        status: 'accepted',
        is_self: false,
        currency_code: null,
        amount_owed_local: null,
        amount_paid_local: null,
        ...over,
    } as unknown as SplitBillParticipant;
}

/** Roll straight to the viewer's currency with no FX in play. */
function totals(
    bills: DebtBill[],
    parts: Record<string, SplitBillParticipant[]>,
    userId: string | undefined = ME,
    rates: Record<string, number> = {},
    cur = 'GBP',
) {
    const exposure = computeExposure(bills, parts, userId);
    return {
        ...sumExposureInUserCurrency(exposure.contributions, cur, rates),
        activeCount: exposure.activeCount,
        activeCurrencies: exposure.activeCurrencies,
    };
}

describe('computeExposure — creator side', () => {
    it('sums what other participants still owe into owesYou', () => {
        const b = bill({ id: 'b1' });
        const t = totals([b], {
            b1: [
                part('b1', { user_id: 'f1', contact_name: 'Sara', amount_owed: 42 }),
                part('b1', { user_id: 'f2', contact_name: 'Marcus', amount_owed: 44 }),
            ],
        });
        expect(t.owesYouMinor).toBe(8600);
        expect(t.youOweMinor).toBe(0);
    });

    it("never counts the creator's own row as owing themselves", () => {
        const b = bill({ id: 'b1' });
        const t = totals([b], {
            b1: [
                part('b1', { user_id: ME, is_self: true, amount_owed: 30 }),
                part('b1', { user_id: 'f1', contact_name: 'Sara', amount_owed: 20 }),
            ],
        });
        expect(t.owesYouMinor).toBe(2000);
        expect(t.youOweMinor).toBe(0);
    });

    it('drops paid and declined participants', () => {
        const b = bill({ id: 'b1' });
        const t = totals([b], {
            b1: [
                part('b1', { user_id: 'f1', contact_name: 'Sara', amount_owed: 42, status: 'paid' }),
                part('b1', { user_id: 'f2', contact_name: 'Marcus', amount_owed: 44, status: 'declined' }),
                part('b1', { user_id: 'f3', contact_name: 'Dee', amount_owed: 10 }),
            ],
        });
        expect(t.owesYouMinor).toBe(1000);
    });

    it('counts only the remainder for a partially-paid participant', () => {
        const b = bill({ id: 'b1' });
        const t = totals([b], {
            b1: [part('b1', { user_id: 'f1', contact_name: 'Sara', amount_owed: 42, amount_paid: 12 })],
        });
        expect(t.owesYouMinor).toBe(3000);
    });

    it('excludes cancelled bills entirely', () => {
        const t = totals(
            [bill({ id: 'b1', status: 'cancelled' })],
            { b1: [part('b1', { user_id: 'f1', contact_name: 'Sara', amount_owed: 42 })] },
        );
        expect(t.owesYouMinor).toBe(0);
        expect(t.activeCount).toBe(0);
    });

    it('puts the self row on an i_owe_them bill into youOwe', () => {
        const b = bill({ id: 'b1', direction: 'i_owe_them', payee_contact_name: 'Dee' });
        const t = totals([b], {
            b1: [part('b1', { user_id: ME, is_self: true, amount_owed: 24.5 })],
        });
        expect(t.youOweMinor).toBe(2450);
        expect(t.owesYouMinor).toBe(0);
    });
});

describe('computeExposure — participant side', () => {
    it("puts my outstanding share on someone else's bill into youOwe", () => {
        const b = bill({ id: 'b1', creator_id: THEM });
        const t = totals([b], {
            b1: [
                part('b1', { user_id: THEM, is_self: true, amount_owed: 30 }),
                part('b1', { user_id: ME, contact_name: 'Me', amount_owed: 24.5 }),
            ],
        });
        expect(t.youOweMinor).toBe(2450);
        expect(t.owesYouMinor).toBe(0);
    });

    it('denominates my share in MY locked currency, not the bill currency', () => {
        // Bill in EUR; I accepted at 0.85, so I owe £17.00 not €20.00.
        const b = bill({ id: 'b1', creator_id: THEM, currency: 'EUR' });
        const parts = {
            b1: [
                part('b1', {
                    user_id: ME,
                    contact_name: 'Me',
                    amount_owed: 20,
                    currency_code: 'GBP',
                    amount_owed_local: 17,
                    fx_rate_locked: 0.85,
                }),
            ],
        };
        const exposure = computeExposure([b], parts, ME);
        expect(exposure.activeCurrencies).toEqual(['GBP']);
        // No rate needed — the leg is already in the viewer's currency.
        expect(sumExposureInUserCurrency(exposure.contributions, 'GBP', {}).youOweMinor).toBe(1700);
    });

    it('puts my outstanding share of an i_owe_them bill into owesYou', () => {
        const b = bill({ id: 'b1', creator_id: THEM, direction: 'i_owe_them' });
        const t = totals([b], {
            b1: [part('b1', { user_id: ME, contact_name: 'Me', amount_owed: 15 })],
        });
        expect(t.owesYouMinor).toBe(1500);
        expect(t.youOweMinor).toBe(0);
    });
});

describe('computeExposure — counting and FX', () => {
    it('counts bills with exposure, not bills', () => {
        const withExposure = bill({ id: 'b1' });
        const settled = bill({ id: 'b2' });
        const exposure = computeExposure([withExposure, settled], {
            b1: [part('b1', { user_id: 'f1', contact_name: 'Sara', amount_owed: 42 })],
            b2: [part('b2', { user_id: 'f1', contact_name: 'Sara', amount_owed: 42, status: 'paid' })],
        }, ME);
        expect(exposure.activeCount).toBe(1);
    });

    it('converts a foreign-currency leg through the supplied rate', () => {
        const b = bill({ id: 'b1', currency: 'USD' });
        const t = totals(
            [b],
            { b1: [part('b1', { user_id: 'f1', contact_name: 'Sara', amount_owed: 100 })] },
            ME,
            { USD: 0.8 },
        );
        expect(t.activeCurrencies).toEqual(['USD']);
        expect(t.owesYouMinor).toBe(8000);
    });

    it('skips a leg with no rate rather than guessing one', () => {
        const gbp = bill({ id: 'b1' });
        const usd = bill({ id: 'b2', currency: 'USD' });
        const t = totals([gbp, usd], {
            b1: [part('b1', { user_id: 'f1', contact_name: 'Sara', amount_owed: 10 })],
            b2: [part('b2', { user_id: 'f2', contact_name: 'Marcus', amount_owed: 100 })],
        });
        // The GBP leg still lands; the USD one contributes nothing at all.
        expect(t.owesYouMinor).toBe(1000);
    });

    it('exposureRatesUsable gates on every currency having a rate', () => {
        expect(exposureRatesUsable(['GBP'], 'GBP', {})).toBe(true);
        expect(exposureRatesUsable(['GBP', 'USD'], 'GBP', {})).toBe(false);
        expect(exposureRatesUsable(['GBP', 'USD'], 'GBP', { USD: 0.8 })).toBe(true);
    });

    it('returns nothing without a signed-in user', () => {
        const exposure = computeExposure(
            [bill({ id: 'b1' })],
            { b1: [part('b1', { user_id: 'f1', contact_name: 'Sara', amount_owed: 42 })] },
            undefined,
        );
        expect(exposure).toEqual({ contributions: [], activeCount: 0, activeCurrencies: [] });
    });
});

describe('countPendingInvites', () => {
    it("counts only open bills I didn't create where my row is still pending", () => {
        const mine = bill({ id: 'b1' });
        const theirsPending = bill({ id: 'b2', creator_id: THEM });
        const theirsAccepted = bill({ id: 'b3', creator_id: THEM });
        const theirsClosed = bill({ id: 'b4', creator_id: THEM, status: 'completed' });
        const n = countPendingInvites(
            [mine, theirsPending, theirsAccepted, theirsClosed],
            {
                b1: [part('b1', { user_id: ME, is_self: true, status: 'pending' })],
                b2: [part('b2', { user_id: ME, status: 'pending' })],
                b3: [part('b3', { user_id: ME, status: 'accepted' })],
                b4: [part('b4', { user_id: ME, status: 'pending' })],
            },
            ME,
        );
        expect(n).toBe(1);
    });
});
