// Money rules for the Friends tab's balance line.
//
// deriveFriendBalances composes hooks/useSplitBills' own helpers and adds no
// arithmetic, so these pin the RULES around that composition: who gets a line,
// which direction it reads, which currency it lands in, and when a bill is
// unambiguous enough to deep-link a settle into.

// netMinorInUserCurrency lives in hooks/useSplitBills, which reaches supabase
// (and through it expo-secure-store) at import time. Stubbing the client keeps
// this a pure test of the rule, as elsewhere in the suite.
jest.mock('../lib/supabase', () => ({
    supabase: { from: jest.fn(), rpc: jest.fn(), channel: jest.fn(), removeChannel: jest.fn(), auth: { getUser: jest.fn() } },
}));

import { deriveFriendBalances } from '../lib/friendBalances';
import type { DebtLeg, PersonDebt } from '../hooks/useSplitBills';

const leg = (over: Partial<DebtLeg> = {}): DebtLeg => ({
    billId: 'bill-1',
    billTitle: 'Dinner',
    minor: 1250,
    currency: 'GBP',
    sign: 1,
    ...over,
});

const person = (over: Partial<PersonDebt> = {}): PersonDebt => ({
    key: 'u:u1',
    userId: 'u1',
    displayName: 'Sam',
    legs: [leg()],
    currencies: ['GBP'],
    ...over,
});

describe('deriveFriendBalances', () => {
    it('reads a positive net as "they owe you"', () => {
        const out = deriveFriendBalances([person()], 'GBP', {});
        expect(out.u1.netMinor).toBe(1250);
        expect(out.u1.owesYou).toBe(true);
        expect(out.u1.currencyCode).toBe('GBP');
    });

    it('reads a negative net as "you owe them"', () => {
        const out = deriveFriendBalances([person({ legs: [leg({ sign: -1, minor: 800 })] })], 'GBP', {});
        expect(out.u1.netMinor).toBe(-800);
        expect(out.u1.owesYou).toBe(false);
    });

    it('nets opposing legs against each other rather than listing them', () => {
        const out = deriveFriendBalances([person({
            legs: [leg({ billId: 'a', minor: 2000, sign: 1 }), leg({ billId: 'b', minor: 500, sign: -1 })],
        })], 'GBP', {});
        expect(out.u1.netMinor).toBe(1500);
        expect(out.u1.owesYou).toBe(true);
    });

    // An all-square friend is not a friend with a £0.00 line.
    it('omits a friend who nets to zero', () => {
        const out = deriveFriendBalances([person({
            legs: [leg({ billId: 'a', minor: 1000, sign: 1 }), leg({ billId: 'b', minor: 1000, sign: -1 })],
        })], 'GBP', {});
        expect(out.u1).toBeUndefined();
    });

    // A name typed into a bill is not someone who can appear in the friends list.
    it('omits counterparties with no linked account', () => {
        const out = deriveFriendBalances([person({ key: 'n:dan', userId: null })], 'GBP', {});
        expect(Object.keys(out)).toEqual([]);
    });

    describe('soleLeg — what the settle button is allowed to deep-link into', () => {
        it('is the bill when exactly one is outstanding', () => {
            const out = deriveFriendBalances([person({ legs: [leg({ billId: 'only' })] })], 'GBP', {});
            expect(out.u1.soleLeg?.billId).toBe('only');
        });

        it('is null when the balance spans several bills, so it routes to the list', () => {
            const out = deriveFriendBalances([person({
                legs: [leg({ billId: 'a' }), leg({ billId: 'b' })],
            })], 'GBP', {});
            expect(out.u1.soleLeg).toBeNull();
        });
    });

    describe('foreign currency', () => {
        it('converts into the viewer currency when a rate is available', () => {
            const out = deriveFriendBalances(
                [person({ legs: [leg({ currency: 'EUR', minor: 1000 })], currencies: ['EUR'] })],
                'GBP',
                { EUR: 0.5 },
            );
            expect(out.u1.netMinor).toBe(500);
            expect(out.u1.currencyCode).toBe('GBP');
        });

        // The regression that matters: a failed rate fetch must never make a
        // real debt look settled.
        it('falls back to the legs own currency when the rate is missing', () => {
            const out = deriveFriendBalances(
                [person({ legs: [leg({ currency: 'EUR', minor: 1000, sign: -1 })], currencies: ['EUR'] })],
                'GBP',
                {},
            );
            expect(out.u1).toBeDefined();
            expect(out.u1.netMinor).toBe(-1000);
            expect(out.u1.currencyCode).toBe('EUR');
            expect(out.u1.owesYou).toBe(false);
        });

        it('omits only when several currencies cannot be converted at all', () => {
            const out = deriveFriendBalances(
                [person({
                    legs: [leg({ currency: 'EUR' }), leg({ billId: 'b', currency: 'USD' })],
                    currencies: ['EUR', 'USD'],
                })],
                'GBP',
                {},
            );
            expect(out.u1).toBeUndefined();
        });
    });
});
